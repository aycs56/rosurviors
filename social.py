"""Authenticated lobby, party lifecycle and cooperative room relay (client v16).

Combat is simulated by the elected client host, as in the preserved client.
This module never grants items, experience or other authoritative save changes.
"""
import asyncio
from dataclasses import dataclass, field
import hashlib
import json
import math
import secrets
import time

from aiohttp import web, WSMsgType
from access_web import AccessWebSocket
from psycopg.types.json import Jsonb
from probability_settings import snapshot

PARTY_MAX = 3
CHANNEL_CAPACITY = 25
RECONNECT_SECONDS = 120
HOST_PACKETS = {'go', 'mobs', 'got', 'cast', 't3', 'chest', 'bank', 'roll', 'rolled', 'win', 'over', 'bye'}
MEMBER_PACKETS = {'me', 'hits', 'acts', 'take', 'help', 'skills', 'rollPick', 'inc'}


@dataclass(eq=False)
class Peer:
    ws: object
    member: object
    mode: str
    channel: int = 1
    x: float = 0
    y: float = 0
    f: int = 0
    room: object = None
    session: str = ''
    run_id: str = ''
    budget: float = 240
    budget_at: float = field(default_factory=time.monotonic)


@dataclass
class Member:
    mid: int
    char: dict
    look: dict
    profile: dict = field(default_factory=dict)
    lobby: object = None
    run: object = None
    away: object = None
    group: str = ''
    seen: float = field(default_factory=time.monotonic)
    registration: object = field(default_factory=asyncio.Lock, repr=False)
    departure: object = field(default=None, repr=False)


@dataclass
class Party:
    key: str
    leader: int
    members: list
    trip: object = None
    ready: set = field(default_factory=set)
    deadline: float = 0
    room: object = None
    launching: bool = False


@dataclass
class Room:
    key: str
    allowed: set
    characters: dict = field(default_factory=dict)
    stage: str = ''
    peers: dict = field(default_factory=dict)
    host: int = 0
    seen: float = field(default_factory=time.monotonic)
    probabilities: object = None


class ProtocolError(Exception):
    pass


def number(value, lower, upper):
    if type(value) not in (int, float) or not math.isfinite(value) or not lower <= value <= upper:
        raise ProtocolError('number')
    return value


def clean_look(value, char):
    if not isinstance(value, dict):
        raise ProtocolError('look')
    look = {'job': char['job'], 'gender': char.get('look', {}).get('gender', 'm')}
    if char.get('promotion'):
        look['promotion'] = char['promotion']
    for key in ('hair', 'hairColor', 'cloth'):
        look[key] = int(number(value.get(key, char.get('look', {}).get(key, 0)), 0, 4096))
    if value.get('peco') is True:
        look['peco'] = True
    equip = value.get('equip', {})
    if not isinstance(equip, dict) or len(equip) > 12:
        raise ProtocolError('equip')
    look['equip'] = {k: int(number(v, 0, 10000000)) for k, v in equip.items()
                     if k in ('headTop', 'headMid', 'headLow', 'weapon', 'shield', 'offhand', 'cart') and v is not None}
    pet = value.get('pet')
    if isinstance(pet, str) and len(pet) <= 80:
        look['pet'] = pet
    return look


class SocialHub:
    def __init__(self, connect, authenticate, reject, bounded, stages):
        self.connect, self.authenticate, self.reject = connect, authenticate, reject
        self.bounded, self.stages = bounded, stages
        self.members, self.parties, self.rooms, self.invites = {}, {}, {}, {}
        self.task = None
        self.cleanups = set()

    async def start(self, app):
        self.task = asyncio.create_task(self.maintain())

    async def shutdown(self, app):
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
        peers = [p for m in list(self.members.values()) for p in (m.lobby, m.run, m.away) if p is not None]
        await asyncio.gather(*(p.ws.close(code=1001) for p in peers), return_exceptions=True)
        if self.cleanups:
            await asyncio.gather(*list(self.cleanups), return_exceptions=True)

    async def send(self, peer, value):
        if peer is not None and not peer.ws.closed:
            try:
                await peer.ws.send_json(value)
            except (ConnectionError, RuntimeError):
                pass

    async def broadcast(self, peers, value, exclude=None):
        await asyncio.gather(*(self.send(p, value) for p in list(peers) if p is not None and p is not exclude))

    def lobby_peers(self, channel=None):
        return [m.lobby for m in self.members.values() if m.lobby is not None
                and (channel is None or m.lobby.channel == channel)]

    def lobbies(self):
        count = sum(any(p is not None for p in (m.lobby, m.run, m.away)) for m in self.members.values())
        return {'lobbies': [{'id': 1, 'up': True, 'state': 'full' if count >= 2000 else 'crowded' if count >= 1500 else 'normal',
                             'n': count, 'max': 2000}]}

    def player(self, peer):
        m = peer.member
        return {'id': m.mid, 'name': m.char['name'], 'look': m.look, 'x': peer.x, 'y': peer.y, 'f': peer.f}

    def mate(self, peer):
        return {'mid': peer.member.mid, 'name': peer.member.char['name'], 'look': peer.member.look}

    def party(self, member):
        return self.parties.get(member.group)

    def roster_member(self, member):
        c = member.char
        return {'mid': member.mid, 'id': member.mid, 'name': c['name'], 'job': c['job'],
                'promotion': c.get('promotion'), 'gender': member.look['gender'],
                'level': c.get('level', 1), 'jobLevel': c.get('jobLevel', 1), 'gs': member.profile.get('gs', 0),
                'online': member.lobby is not None,
                'channel': member.lobby.channel if member.lobby is not None else 0, 'inRun': member.run is not None}

    async def party_state(self, party):
        if party is None:
            return
        members = [self.members[mid] for mid in party.members if mid in self.members]
        roster = [self.roster_member(m) for m in members]
        await asyncio.gather(*(self.send(m.lobby, {'t': 'party', 'p': {'me': m.mid, 'leader': party.leader, 'members': roster}})
                               for m in members))

    async def party_message(self, party, value):
        await self.broadcast([self.members[mid].lobby for mid in party.members if mid in self.members], value)

    async def error(self, member, why, name=None):
        await self.send(member.lobby, {'t': 'partyErr', 'why': why, **({'name': name} if name else {})})

    def identity(self, hello):
        token = hello.get('token')
        if not isinstance(token, str) or not 1 <= len(token) <= 256:
            raise ProtocolError('token')
        with self.connect() as con:
            account = self.authenticate(con, token)
            chars = json.loads(account['doc'].get('characters.v1', '[]'))
            char = next((c for c in chars if c.get('name') == hello.get('name')), None)
            if char is None:
                raise ProtocolError('character')
            return account['id'], char

    async def socket(self, request):
        ws = AccessWebSocket(max_msg_size=262144, heartbeat=30)
        await ws.prepare(request)
        peer = None
        try:
            msg = await ws.receive(timeout=15)
            if msg.type != WSMsgType.TEXT:
                return ws
            hello = json.loads(msg.data)
            self.bounded(hello)
            if not isinstance(hello, dict) or hello.get('t') != 'hello' or request.query.get('l', '1') != '1':
                raise ProtocolError('hello')
            mid, char = await asyncio.to_thread(self.identity, hello)
            look = clean_look(hello.get('look', {}), char)
            member = self.members.get(mid)
            if member is None:
                member = Member(mid, char, look)
                self.members[mid] = member
            mode = 'run' if hello.get('run') is True or request.path == '/ws-run' else 'away' if hello.get('away') else 'lobby'
            peer = Peer(ws, member, mode)
            if mode=='run':
                if hello.get('runId') is not None and (not isinstance(hello['runId'],str) or len(hello['runId'])>80):raise ProtocolError('runId')
                peer.run_id=hello.get('runId','')
            peer.session = hashlib.sha256(hello['token'].encode()).hexdigest()
            async with member.registration:
                if member.char['id'] != char['id']:
                    if member.run is not None:
                        raise ProtocolError('character in run')
                    await self.leave_party(member)
                member.char, member.look, member.seen = char, look, time.monotonic()
                previous = getattr(member, mode)
                if previous is not None:
                    await self.detach(previous)
                setattr(member, mode, peer)
                if previous is not None:
                    await previous.ws.close(code=4000 if previous.session == peer.session else 4005, message=b'Replaced connection')
                if mode == 'run':
                    await self.join_run(peer)
                elif mode == 'lobby':
                    peer.x, peer.y = number(hello.get('x', 0), -100000, 100000), number(hello.get('y', 0), -100000, 100000)
                    peer.f = int(number(hello.get('f', 0), 0, 511))
                    # hello.chl is a language list, not a channel preference.
                    channel = next((n for n in range(1, 81) if len([p for p in self.lobby_peers(n) if p is not peer]) < CHANNEL_CAPACITY), 0)
                    if not channel:
                        raise ProtocolError('full')
                    peer.channel = channel
                    await self.welcome(peer)
                    await self.broadcast(self.lobby_peers(channel), {'t': 'join', 'p': self.player(peer)}, peer)
                    await self.send(peer, {'t': 'friends', 'list': [], 'asks': []})
                    if member.group:
                        await self.party_state(self.party(member))
                    else:
                        await self.send(peer, {'t': 'party', 'p': None})
            async for msg in ws:
                if msg.type != WSMsgType.TEXT:
                    continue
                data = json.loads(msg.data)
                self.bounded(data)
                if not isinstance(data, dict):
                    raise ProtocolError('message')
                now = time.monotonic()
                peer.budget = min(240, peer.budget + (now - peer.budget_at) * 120) - 1
                peer.budget_at = now
                if peer.budget < 0:
                    raise ProtocolError('rate')
                member.seen = now
                if mode == 'run':
                    await self.run_message(peer, data)
                elif mode == 'lobby':
                    await self.lobby_message(peer, data)
        except (ValueError, TypeError, KeyError, ProtocolError, self.reject, asyncio.TimeoutError):
            await ws.close(code=1008)
        finally:
            if peer is not None:
                # aiohttp may cancel a request as its transport disappears.
                # Room cleanup and host election must outlive that request.
                cleanup = asyncio.create_task(self.detach(peer))
                self.cleanups.add(cleanup)
                cleanup.add_done_callback(self.cleanups.discard)
                await asyncio.shield(cleanup)
            await ws.close()
        return ws

    async def welcome(self, peer):
        await self.send(peer, {'t': 'welcome', 'id': peer.member.mid, 'players': [self.player(p) for p in self.lobby_peers(peer.channel) if p is not peer], 'channel': peer.channel})

    async def lobby_message(self, peer, data):
        member, kind = peer.member, data.get('t')
        if member.lobby is not peer:
            return
        if kind == 'channels':
            counts = {n: len(self.lobby_peers(n)) for n in range(1, 81)}
            last = min(80, max([n for n, c in counts.items() if c] or [1]) + 1)
            await self.send(peer, {'t': 'channels', 'c': [[n, counts[n]] for n in range(1, last + 1)], 'me': peer.channel})
        elif kind == 'hop':
            channel = data.get('n')
            if type(channel) is not int or not 1 <= channel <= 80:
                raise ProtocolError('channel')
            if channel == peer.channel:
                return
            if len(self.lobby_peers(channel)) >= CHANNEL_CAPACITY:
                await self.send(peer, {'t': 'hopErr', 'e': 'full'})
                return
            await self.broadcast(self.lobby_peers(peer.channel), {'t': 'leave', 'id': member.mid}, peer)
            peer.channel = channel
            await self.welcome(peer)
            await self.broadcast(self.lobby_peers(channel), {'t': 'join', 'p': self.player(peer)}, peer)
            await self.party_state(self.party(member))
        elif kind == 'move':
            peer.x, peer.y = number(data.get('x'), -100000, 100000), number(data.get('y'), -100000, 100000)
            peer.f = int(number(data.get('f'), 0, 511))
            await self.broadcast(self.lobby_peers(peer.channel), {'t': 'moves', 'm': [[member.mid, peer.x, peer.y, peer.f]]}, peer)
        elif kind == 'look':
            member.look = clean_look(data.get('look'), member.char)
            await self.broadcast(self.lobby_peers(peer.channel), {'t': 'look', 'id': member.mid, 'look': member.look}, peer)
        elif kind == 'profile':
            profile = data.get('p')
            if not isinstance(profile, dict) or len(json.dumps(profile)) > 65536:
                raise ProtocolError('profile')
            member.profile = profile | {'level': member.char.get('level', 1), 'jobLevel': member.char.get('jobLevel', 1), 'gs': number(profile.get('gs', 0), 0, 100000000)}
            await self.party_state(self.party(member))
        elif kind == 'inspect':
            target = self.members.get(data.get('id'))
            if target is not None and target.lobby is not None:
                await self.send(peer, {'t': 'profile', 'id': target.mid, 'p': target.profile, 'name': target.char['name'], 'look': target.look})
        elif kind == 'emote':
            emote = int(number(data.get('e'), 0, 1000))
            await self.broadcast(self.lobby_peers(peer.channel), {'t': 'emote', 'id': member.mid, 'e': emote})
        elif kind in ('chat', 'whisper'):
            await self.chat(peer, data)
        elif kind in ('partyInvite', 'partyInviteFar'):
            target = self.members.get(data.get('id')) if kind == 'partyInvite' else next((m for m in self.members.values() if m.char['name'] == data.get('name')), None)
            await self.invite(member, target, far=kind.endswith('Far'))
        elif kind in ('partyReply', 'partyReplyFar', 'partyJoinFar'):
            await self.reply(member, data.get('ok') is True or kind == 'partyJoinFar')
        elif kind == 'partyLeave':
            await self.leave_party(member)
        elif kind in ('partyKick', 'partyLead'):
            party = self.party(member)
            if party is None or party.leader != member.mid:
                await self.error(member, 'notLeader')
            elif data.get('mid') in party.members and data['mid'] != member.mid:
                target = self.members[data['mid']]
                if kind == 'partyKick':
                    await self.error(target, 'kicked')
                    await self.leave_party(target)
                else:
                    await self.cancel_check(party, 'cancel')
                    party.leader = target.mid
                    await self.party_state(party)
        elif kind == 'partyGo':
            await self.propose(member, data.get('trip'))
        elif kind == 'partyReady':
            party = self.party(member)
            if party is not None and party.trip is not None:
                if data.get('ok') is not True:
                    await self.cancel_check(party, 'declined', member.char['name'])
                else:
                    party.ready.add(member.mid)
                    await self.ready(party)

    async def chat(self, peer, data):
        text = data.get('text')
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= 500:
            return
        m = peer.member
        packet = {'t': 'chat', 'id': m.mid, 'name': m.char['name'], 'text': text, 'ch': data.get('ch', 'local')}
        if data.get('t') == 'whisper':
            target = next((u for u in self.members.values() if u.char['name'] == data.get('to') and u.lobby is not None), None)
            if target is None:
                await self.send(peer, {'t': 'whisperErr', 'name': data.get('to', ''), 'e': 'offline'})
            else:
                await self.send(target.lobby, packet | {'t': 'whisper', 'out': False})
                await self.send(peer, packet | {'t': 'whisper', 'out': True, 'name': target.char['name'], 'id': target.mid})
        elif peer.mode == 'run' and peer.room is not None:
            await self.broadcast(peer.room.peers.values(), packet)
        elif data.get('ch') == 'party':
            party = self.party(m)
            if party is not None:
                await self.broadcast([self.members[mid].lobby for mid in party.members], packet)
        else:
            await self.broadcast(self.lobby_peers(peer.channel), packet)

    async def invite(self, member, target, far=False):
        party = self.party(member)
        reason = 'notLeader' if party and party.leader != member.mid else 'full' if party and len(party.members) >= PARTY_MAX else None
        if target is None or target is member or target.lobby is None:
            reason = reason or 'offline'
        elif target.group or target.mid in self.invites or target.run is not None:
            reason = reason or 'busy'
        if reason:
            await self.error(member, reason)
            return
        self.invites[target.mid] = (member.mid, time.monotonic() + 30)
        await self.send(target.lobby, {'t': 'partyAskFar' if far else 'partyAsk', 'id': member.mid, 'name': member.char['name'], 'lb': 1})

    async def reply(self, member, accepted):
        pending = self.invites.pop(member.mid, None)
        if pending is None or pending[1] < time.monotonic():
            await self.error(member, 'timeout')
            return
        inviter = self.members.get(pending[0])
        if inviter is None or inviter.lobby is None:
            await self.error(member, 'gone')
            return
        if not accepted:
            await self.error(inviter, 'declined', member.char['name'])
            return
        party = self.party(inviter)
        if member.group or inviter.run is not None:
            await self.error(member, 'busy')
            return
        if party is not None and (len(party.members) >= PARTY_MAX or party.leader != inviter.mid or party.trip is not None):
            await self.error(member, 'full' if len(party.members) >= PARTY_MAX else 'busy')
            return
        if party is None:
            party = Party(secrets.token_hex(12), inviter.mid, [inviter.mid])
            self.parties[party.key] = party
            inviter.group = party.key
        party.members.append(member.mid)
        member.group = party.key
        await self.party_state(party)

    async def cancel_check(self, party, why, name=None):
        if party.trip is None:
            return
        party.trip, party.ready, party.deadline = None, set(), 0
        await self.party_message(party, {'t': 'partyCheckEnd', 'why': why, **({'name': name} if name else {})})

    async def leave_party(self, member):
        if member.departure is None:
            task = asyncio.create_task(self.finish_departure(member))
            member.departure = task
            self.cleanups.add(task)
            def finished(done):
                self.cleanups.discard(done)
                if member.departure is done:
                    member.departure = None
            task.add_done_callback(finished)
        await asyncio.shield(member.departure)

    async def finish_departure(self, member):
        party = self.party(member)
        if party is None:
            return
        await self.cancel_check(party, 'gone', member.char['name'])
        if self.party(member) is not party:
            return
        party.members.remove(member.mid)
        member.group = ''
        dissolved = len(party.members) < 2
        if dissolved:
            self.parties.pop(party.key, None)
            for mid in party.members:
                self.members[mid].group = ''
        elif party.leader == member.mid:
            party.leader = party.members[0]
        if party.room is not None:
            party.room.allowed.discard(member.mid)
            def revoke():
                with self.connect() as con:con.execute('UPDATE localro.probability_group_members SET revoked=true WHERE group_id=%s AND account=%s',(party.room.key,member.mid))
            await asyncio.to_thread(revoke)
            run_peer = party.room.peers.get(member.mid)
            if run_peer is not None:
                await self.detach(run_peer)
                await run_peer.ws.close(code=4000, message=b'Left party')
        await self.send(member.lobby, {'t': 'party', 'p': None})
        if dissolved:
            for mid in party.members:
                other = self.members[mid]
                await self.send(other.lobby, {'t': 'party', 'p': None})
        else:
            await self.party_state(party)

    async def propose(self, member, trip):
        party = self.party(member)
        if party is None or party.leader != member.mid:
            await self.error(member, 'notLeader')
            return
        if party.launching:
            await self.error(member,'busy')
            return
        if not isinstance(trip, dict) or trip.get('stage') not in self.stages or not isinstance(trip.get('diff'), dict):
            raise ProtocolError('trip')
        if any(self.members[mid].lobby is None or self.members[mid].run is not None for mid in party.members):
            await self.party_message(party, {'t': 'partyCheckEnd', 'why': 'away'})
            return
        await self.cancel_check(party, 'cancel')
        party.trip = {'stage': trip['stage'], 'diff': trip['diff']}
        party.ready, party.deadline = {member.mid}, time.monotonic() + 30
        await self.ready(party)

    async def ready(self, party):
        if party.launching:return
        if set(party.members) <= party.ready:
            party.launching=True
            trip=party.trip
            members=list(party.members)
            room = Room(secrets.token_urlsafe(24), set(party.members),
                        {mid: self.members[mid].char['id'] for mid in party.members}, party.trip['stage'])
            def prepare():
                with self.connect() as con:
                    rates=snapshot(con)
                    con.execute('INSERT INTO localro.probability_groups(id,stage,probabilities) VALUES(%s,%s,%s)',(room.key,room.stage,Jsonb(rates)))
                    for mid,cid in room.characters.items():
                        con.execute('INSERT INTO localro.probability_group_members(group_id,account,character_id) VALUES(%s,%s,%s)',(room.key,mid,cid))
                    return rates
            try:room.probabilities=await asyncio.to_thread(prepare)
            finally:party.launching=False
            if self.parties.get(party.key) is not party or party.trip is not trip or party.members!=members:
                def discard():
                    with self.connect() as con:
                        con.execute('DELETE FROM localro.probability_group_members WHERE group_id=%s',(room.key,))
                        con.execute('DELETE FROM localro.probability_groups WHERE id=%s',(room.key,))
                await asyncio.to_thread(discard)
                return
            self.rooms[room.key] = room
            party.room = room
            # gk enables a separate server-loot API in this client. The room ID
            # stays internal; the existing cooperative roll protocol is used.
            trip = {**party.trip,'probabilities':room.probabilities,'probabilityGroup':room.key}
            party.trip, party.ready, party.deadline = None, set(), 0
            await self.party_message(party, {'t': 'partyStart', 'trip': trip})
        else:
            await self.party_message(party, {'t': 'partyCheck', 'trip': party.trip, 'ready': sorted(party.ready)})

    async def join_run(self, peer):
        member = peer.member
        party = self.party(member)
        room = party.room if party is not None else None
        if peer.run_id:
            def saved_room():
                with self.connect() as con:
                    run=con.execute('SELECT * FROM localro.runs WHERE id=%s AND account=%s AND character_id=%s',(peer.run_id,member.mid,member.char['id'])).fetchone()
                    if not run:raise ProtocolError('runId')
                    group=run.get('probability_group')
                    if not group:return None
                    member_row=con.execute('SELECT run_id FROM localro.probability_group_members WHERE group_id=%s AND account=%s AND character_id=%s AND NOT revoked',(group,member.mid,member.char['id'])).fetchone()
                    if not member_row or member_row['run_id']!=peer.run_id:raise ProtocolError('room')
                    rows=con.execute('SELECT account,character_id FROM localro.probability_group_members WHERE group_id=%s AND NOT revoked',(group,)).fetchall()
                    return group,run['stage'],run['probabilities'],{r['account']:r['character_id'] for r in rows}
            saved=await asyncio.to_thread(saved_room)
            if saved:
                key,stage,rates,characters=saved
                room=self.rooms.get(key)
                if room is None:
                    room=Room(key,set(characters),characters,stage,probabilities=rates)
                    self.rooms[key]=room
        if room is None:
            room = next((r for r in self.rooms.values() if r.allowed == {member.mid} and not r.peers and time.monotonic() - r.seen < RECONNECT_SECONDS), None)
        if room is None:
            room = Room(secrets.token_urlsafe(24), {member.mid}, {member.mid: member.char['id']})
            self.rooms[room.key] = room
        if member.mid not in room.allowed or room.characters.get(member.mid) != member.char['id']:
            raise ProtocolError('room')
        peer.room = room
        room.peers[member.mid] = peer
        room.seen = time.monotonic()
        if room.host not in room.peers:
            room.host = member.mid
        await self.send(peer, {'t': 'runWelcome', 'me': member.mid, 'host': room.host, 'mates': [self.mate(p) for p in room.peers.values() if p is not peer], 'probabilities':room.probabilities})
        await self.broadcast(room.peers.values(), {'t': 'runJoin', 'm': self.mate(peer)}, peer)
        await self.party_state(party)

    async def run_message(self, peer, data):
        room, member = peer.room, peer.member
        if room is None or room.peers.get(member.mid) is not peer or member.mid not in room.allowed:
            return
        room.seen = time.monotonic()
        if data.get('t') == 'chat':
            await self.chat(peer, data)
            return
        packet = data.get('d')
        if data.get('t') != 'run' or not isinstance(packet, dict):
            return
        kind = packet.get('k')
        if kind not in HOST_PACKETS | MEMBER_PACKETS or kind in HOST_PACKETS and room.host != member.mid:
            return
        await self.broadcast(room.peers.values(), {'t': 'run', 'from': member.mid, 'd': packet}, peer)

    async def detach(self, peer):
        member = peer.member
        if getattr(member, peer.mode) is not peer:
            return
        setattr(member, peer.mode, None)
        member.seen = time.monotonic()
        if peer.mode == 'lobby':
            await self.broadcast(self.lobby_peers(peer.channel), {'t': 'leave', 'id': member.mid})
        elif peer.mode == 'run' and peer.room is not None:
            room = peer.room
            if room.peers.get(member.mid) is peer:
                room.peers.pop(member.mid)
                room.seen = time.monotonic()
                changed = room.host == member.mid and bool(room.peers)
                if changed:
                    room.host = next(iter(room.peers))
                await self.broadcast(room.peers.values(), {'t': 'runLeave', 'mid': member.mid})
                if changed:
                    await self.broadcast(room.peers.values(), {'t': 'runHost', 'mid': room.host})
        await self.party_state(self.party(member))

    async def maintain(self):
        while True:
            await asyncio.sleep(5)
            now = time.monotonic()
            for mid, pending in list(self.invites.items()):
                if pending[1] < now:
                    self.invites.pop(mid, None)
                    inviter = self.members.get(pending[0])
                    if inviter is not None:
                        await self.error(inviter, 'timeout')
            for party in list(self.parties.values()):
                if party.trip is not None and party.deadline < now:
                    await self.cancel_check(party, 'timeout')
            for mid, member in list(self.members.items()):
                if all(p is None for p in (member.lobby, member.run, member.away)) and now - member.seen > RECONNECT_SECONDS:
                    await self.leave_party(member)
                    self.invites.pop(mid, None)
                    self.members.pop(mid, None)
            for key, room in list(self.rooms.items()):
                if not room.peers and now - room.seen > RECONNECT_SECONDS:
                    self.rooms.pop(key, None)
                    for party in self.parties.values():
                        if party.room is room:
                            party.room = None


SOCIAL_KEY = web.AppKey('social_hub', SocialHub)
