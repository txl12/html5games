"""Two independent processes attempt the same expired PvE round on a shared save."""
from concurrent.futures import ProcessPoolExecutor
from contextlib import closing
import json
import multiprocessing
from pathlib import Path
import tempfile
import threading
import time
import unittest

import round_clock
import server
from test_game import Browser


def expire(db):
    return round_clock.sweep(db)


class WorkerRace(unittest.TestCase):
    def test_processes_share_a_single_commit(self):
        with tempfile.TemporaryDirectory() as folder:
            db=Path(folder)/"pair.sqlite3"
            with server.GameServer(0,db) as service:
                thread=threading.Thread(target=service.serve_forever,args=(.03,),daemon=True)
                thread.start()
                try:
                    client=Browser(service.server_port)
                    client.join("clock_pair","云帆")
                    client.call("start",{"stage":"normal"})
                finally:
                    service.shutdown()
                    thread.join(timeout=5)
            with closing(server.open_db(db)) as conn,conn:
                conn.execute("UPDATE round_clocks SET due=?",(time.time()-1,))
            with ProcessPoolExecutor(max_workers=2,mp_context=multiprocessing.get_context("spawn")) as pool:
                self.assertEqual(sorted(pool.map(expire,[db,db])),[0,1])
            with closing(server.open_db(db)) as conn:
                battle=json.loads(conn.execute("SELECT state FROM battles").fetchone()[0])
                self.assertEqual(battle["round"],2)
                self.assertEqual(sum(e["action"]=="timeout" for e in battle["log"]),1)
                self.assertEqual(conn.execute("SELECT turn FROM round_clocks").fetchone()[0],2)
