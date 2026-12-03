"""Deterministic cancellation coverage for in-memory party transitions."""
import asyncio
from pathlib import Path
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from social import Member, Party, Peer, Room, SocialHub


class Socket:
    def __init__(self):
        self.closed = False
        self.messages = []
    async def send_json(self, value):
        self.messages.append(value)
    async def close(self, **kwargs):
        self.closed = True


class DepartureConnection:
    """Only the persistence boundary is replaced in this cancellation test."""
    def __enter__(self):
        return self
    def __exit__(self, *args):
        pass
    def execute(self, sql, params):
        if not sql.startswith('UPDATE localro.probability_group_members SET revoked=true'):
            raise AssertionError('Unexpected database operation in lifecycle fixture')


class Lifecycle(unittest.IsolatedAsyncioTestCase):
    async def test_cancelled_departure_finishes_host_election_and_party_handoff(self):
        hub = SocialHub(DepartureConnection, None, ValueError, lambda v: None, {})
        group = Party('group', 1, [1, 2, 3])
        room = Room('room', {1, 2, 3})
        group.room = room
        hub.parties[group.key], hub.rooms[room.key] = group, room
        for mid in group.members:
            member = Member(mid, {'id': str(mid), 'name': 'QA' + str(mid), 'job': 'swordsman'}, {'gender': 'm'})
            member.group = group.key
            member.lobby = Peer(Socket(), member, 'lobby')
            member.run = Peer(Socket(), member, 'run', room=room)
            hub.members[mid], room.peers[mid] = member, member.run
        room.host = 1
        old = hub.members[1].run
        entered, release = asyncio.Event(), asyncio.Event()
        original = hub.broadcast
        async def paused(peers, value, exclude=None):
            if value['t'] == 'runLeave':
                entered.set()
                await release.wait()
            await original(peers, value, exclude)
        hub.broadcast = paused
        departure = asyncio.create_task(hub.leave_party(hub.members[1]))
        await entered.wait()
        departure.cancel()
        await asyncio.gather(departure, return_exceptions=True)
        release.set()
        if hub.cleanups:
            await asyncio.wait_for(asyncio.gather(*list(hub.cleanups)), 2)
        self.assertEqual(group.members, [2, 3])
        self.assertEqual(group.leader, 2)
        self.assertEqual(room.host, 2)
        self.assertTrue(old.ws.closed)
        self.assertIsNone(hub.members[1].run)
        for mid in (2, 3):
            self.assertIn({'t': 'runHost', 'mid': 2}, room.peers[mid].ws.messages)


if __name__ == '__main__':
    unittest.main(verbosity=2)
