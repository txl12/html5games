"""Create a separate, verified SQLite save without carrying active login sessions."""
import argparse
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import os
from pathlib import Path
import sqlite3
import tempfile

from server import DEFAULT_DB, WEB


def backup(db=DEFAULT_DB, folder=None):
    source = Path(db).resolve(strict=True)
    target = Path(folder).resolve() if folder else source.parent / "backups"
    target = target.resolve()
    if not source.is_file() or target.is_relative_to(WEB):
        raise ValueError("请选择独立的存档文件和 web 以外的备份目录")
    target.mkdir(parents=True, exist_ok=True)
    output = None
    with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as src:
        tables = {row[0] for row in src.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"accounts", "sessions", "battles"} <= tables:
            raise ValueError("文件不是烽火将星存档")
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        # Reserve a private, unique filename. Existing snapshots are never opened for writing.
        fd, filename = tempfile.mkstemp(dir=target, prefix=f"save-{stamp}-", suffix=".sqlite3")
        os.close(fd)
        output = Path(filename)
        try:
            with closing(sqlite3.connect(output)) as dest:
                src.backup(dest, pages=256)
                dest.execute("PRAGMA journal_mode=DELETE")
                dest.execute("PRAGMA secure_delete=ON")
                with dest:
                    dest.execute("DELETE FROM sessions")
                if dest.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                    raise sqlite3.DatabaseError("备份完整性检查失败")
                if dest.execute("PRAGMA foreign_key_check").fetchone():
                    raise sqlite3.DatabaseError("存档存在缺失的引用")
                missing = dest.execute("""
                    SELECT 1 FROM accounts a WHERE a.current_battle IS NOT NULL
                    AND NOT EXISTS (SELECT 1 FROM battles b
                    WHERE b.owner=a.id AND b.id=a.current_battle) LIMIT 1
                """).fetchone()
                if missing:
                    raise sqlite3.DatabaseError("当前战局缺失")
        except BaseException:
            output.unlink(missing_ok=True)
            raise
    digest = hashlib.sha256()
    with output.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return output, digest.hexdigest()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description="烽火将星 · 本机存档在线备份")
    cli.add_argument("--db", type=Path, default=DEFAULT_DB)
    cli.add_argument("--folder", type=Path, help="默认在源存档旁的 backups 目录生成副本")
    args = cli.parse_args()
    try:
        path, checksum = backup(args.db, args.folder)
    except (OSError, ValueError, sqlite3.Error) as exc:
        cli.error(str(exc))
    print(f"Verified save: {path}\nSHA-256: {checksum}")
