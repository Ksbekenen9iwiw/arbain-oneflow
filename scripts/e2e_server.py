"""Run an isolated Django server backed by a temporary seeded SQLite database.

Used by Playwright E2E tests so browser tests never touch runtime/oneflow.sqlite3
or conflict with a local runserver on port 8000.
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _seed_env(db_path: Path) -> dict[str, str]:
    env = os.environ.copy()
    env.setdefault('ONEFLOW_DEMO', '1')
    env.setdefault('ONEFLOW_DEBUG', '1')
    env.setdefault('ONEFLOW_COMPANY_ARCHIVE', '0')
    env['ONEFLOW_DB'] = str(db_path)
    env['ONEFLOW_TEST_DB'] = str(db_path.with_name('unused_test.sqlite3'))
    return env


def _run_manage(args: list[str], env: dict[str, str]) -> None:
    result = subprocess.run(
        [sys.executable, str(BASE_DIR / 'manage.py'), *args],
        cwd=BASE_DIR,
        env=env,
        check=False,
    )
    if result.returncode != 0:
        raise SystemExit(result.returncode)


def _apply_demo_passwords(env: dict[str, str]) -> None:
    raw = env.get('ONEFLOW_DEMO_ACCOUNTS')
    if not raw:
        return
    accounts = json.loads(raw)
    script = (
        "import json, os\n"
        "from django.contrib.auth.models import User\n"
        "for row in json.loads(os.environ['ONEFLOW_DEMO_ACCOUNTS']):\n"
        "    user = User.objects.get(username=row['username'])\n"
        "    user.set_password(row['password'])\n"
        "    user.save(update_fields=['password'])\n"
    )
    _run_manage(['shell', '-c', script], env)


def main() -> int:
    port = os.environ.get('ONEFLOW_E2E_PORT', '8765')
    tmpdir = Path(tempfile.mkdtemp(prefix='oneflow-e2e-'))
    db_path = tmpdir / 'e2e.sqlite3'
    env = _seed_env(db_path)
    server: subprocess.Popen[bytes] | None = None

    def _stop(_signum=None, _frame=None) -> None:
        nonlocal server
        if server and server.poll() is None:
            server.terminate()

    signal.signal(signal.SIGINT, _stop)
    if hasattr(signal, 'SIGTERM'):
        signal.signal(signal.SIGTERM, _stop)

    try:
        _run_manage(['migrate', '--noinput'], env)
        _run_manage(
            [
                'seed_demo',
                '--fefo-demo',
                '--samples-demo',
                '--supply-demo',
                '--reorder-demo',
            ],
            env,
        )
        _apply_demo_passwords(env)

        server = subprocess.Popen(
            [sys.executable, str(BASE_DIR / 'manage.py'), 'runserver', f'127.0.0.1:{port}', '--noreload'],
            cwd=BASE_DIR,
            env=env,
        )
        return server.wait()
    finally:
        if server and server.poll() is None:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
        shutil.rmtree(tmpdir, ignore_errors=True)


if __name__ == '__main__':
    raise SystemExit(main())
