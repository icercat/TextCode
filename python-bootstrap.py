import io
import linecache
import sys
import traceback
from pyodide.ffi import can_run_sync, run_sync
import textcode_io


class Output(io.TextIOBase):
    def __init__(self, name):
        self.name = name

    def writable(self):
        return True

    def write(self, value):
        textcode_io.write(self.name, value)
        return len(value)

    def flush(self):
        textcode_io.flush()


class Input(io.RawIOBase):
    def __init__(self):
        self.buffer = b""
        self.eof = False

    def readable(self):
        return True

    def readinto(self, dest):
        if not self.buffer and not self.eof:
            if not can_run_sync():
                raise RuntimeError("互動輸入需要支援 WebAssembly JSPI 的新版 Brave 或 Chrome")
            line = run_sync(textcode_io.read())
            if line is None:
                self.eof = True
            else:
                self.buffer = (line + "\n").encode()
        count = min(len(dest), len(self.buffer))
        dest[:count] = self.buffer[:count]
        self.buffer = self.buffer[count:]
        return count


def execute(source):
    filename = "main.py"
    sys.stdout = Output("stdout")
    sys.stderr = Output("stderr")
    sys.stdin = io.TextIOWrapper(io.BufferedReader(Input()), encoding="utf-8")
    sys.argv = [filename]
    linecache.cache[filename] = (len(source), None, source.splitlines(True), filename)
    scope = {"__name__": "__main__", "__file__": filename}
    try:
        exec(compile(source, filename, "exec"), scope)
    except SystemExit as exc:
        if exc.code is None:
            return 0
        if isinstance(exc.code, int):
            return exc.code
        print(exc.code, file=sys.stderr)
        return 1
    except BaseException as exc:
        traceback.print_exception(type(exc), exc, exc.__traceback__.tb_next)
        return 1
    return 0


execute
