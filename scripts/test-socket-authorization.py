"""Real WebSocket throughput and bounded entrance-revocation checks."""
import asyncio
from pathlib import Path
import sys
import time
from types import SimpleNamespace
import unittest
from aiohttp import web, WSMsgType
from aiohttp.test_utils import TestClient, TestServer
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from access_web import AccessWebSocket,GATE_KEY,TOKEN_KEY

class Store:
    def __init__(self):self.calls=0;self.valid=True;self.fail=False;self.delay=0.08
    def valid_session(self,token):
        self.calls+=1;time.sleep(self.delay)
        if self.fail:raise ConnectionError('controlled database outage')
        return self.valid and token=='owned-test-token'

class SocketAuthorization(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.store=Store();self.gate=SimpleNamespace(store=self.store,sockets=set());self.server_sockets=[]
        self.app=web.Application();self.app[GATE_KEY]=self.gate
        async def echo(request):
            request[TOKEN_KEY]=request.query.get('token','owned-test-token')
            ws=AccessWebSocket();await ws.prepare(request);self.server_sockets.append(ws)
            async for message in ws:
                if message.type==WSMsgType.TEXT:await ws.send_str(message.data)
            return ws
        self.app.router.add_get('/ws',echo)
        self.client=TestClient(TestServer(self.app));await self.client.start_server()
    async def asyncTearDown(self):await self.client.close()

    async def test_live_message_stream_does_not_queue_one_database_connection_per_packet(self):
        ws=await self.client.ws_connect('/ws');start=time.monotonic();latest=0
        async def send():
            for n in range(40):
                await ws.send_json({'n':n,'sent':time.monotonic()});await asyncio.sleep(.05)
        task=asyncio.create_task(send())
        for _ in range(40):
            message=await asyncio.wait_for(ws.receive_json(),5);latest=time.monotonic()-message['sent']
        await task
        self.assertLess(latest,.4,f'Last packet was {latest:.3f}s behind after {time.monotonic()-start:.2f}s')
        await ws.close()

    async def test_active_revocation_is_rejected_after_short_check_window(self):
        ws=await self.client.ws_connect('/ws');await ws.send_str('first');self.assertEqual((await ws.receive()).data,'first')
        self.store.valid=False;await asyncio.sleep(.3);await ws.send_str('revoked')
        self.assertIn((await asyncio.wait_for(ws.receive(),1)).type,(WSMsgType.CLOSE,WSMsgType.CLOSED))

    async def test_idle_revocation_preserves_forced_watch_checks(self):
        ws=await self.client.ws_connect('/ws');self.store.valid=False
        self.assertIn((await asyncio.wait_for(ws.receive(),2.5)).type,(WSMsgType.CLOSE,WSMsgType.CLOSED))

    async def test_database_failure_does_not_keep_cached_authorization(self):
        ws=await self.client.ws_connect('/ws');await ws.send_str('first');await ws.receive()
        self.store.fail=True;await asyncio.sleep(.3);await ws.send_str('must-fail')
        self.assertIn((await asyncio.wait_for(ws.receive(),1)).type,(WSMsgType.CLOSE,WSMsgType.CLOSED))

    async def test_authorization_cache_cannot_cross_sockets_or_tokens(self):
        good=await self.client.ws_connect('/ws');await good.send_str('first');await good.receive()
        bad=await self.client.ws_connect('/ws?token=invalid');await bad.send_str('invalid')
        self.assertIn((await asyncio.wait_for(bad.receive(),1)).type,(WSMsgType.CLOSE,WSMsgType.CLOSED))
        await good.close()

    async def test_concurrent_checks_share_result_and_force_rechecks_cached_success(self):
        ws=await self.client.ws_connect('/ws');server=self.server_sockets[-1]
        before=self.store.calls
        self.assertEqual(await asyncio.gather(server.authorized(),server.authorized()),[True,True])
        self.assertEqual(self.store.calls-before,1)
        self.store.valid=False
        self.assertFalse(await server.authorized(force=True))
        self.store.valid=True
        self.assertFalse(await server.authorized(force=True),'failed socket cannot become authorized again')
        await ws.close()

    async def test_first_message_waits_for_real_authorization(self):
        ws=await self.client.ws_connect('/ws');start=time.monotonic();await ws.send_str('first')
        self.assertEqual((await ws.receive()).data,'first')
        self.assertGreaterEqual(time.monotonic()-start,.07)
        await ws.close()

if __name__=='__main__':unittest.main(verbosity=2)
