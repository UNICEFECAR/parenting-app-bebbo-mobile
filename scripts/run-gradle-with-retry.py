#!/usr/bin/env python3
"""Retry observed native dependency outages without retrying code/test failures."""
from collections import deque
import re
import subprocess
import sys
import time


def execute(command):
    tail = deque(maxlen=10000)
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          text=True) as process:
        for line in process.stdout:
            print(line, end="", flush=True)
            tail.append(line)
        return process.wait(), "".join(tail)


def run(command, execute_command=execute, sleep=time.sleep):
    # Keep the existing helper entry point for Gradle; also use it for the
    # deployment-only CocoaPods install in native verification.
    pod_install = command[:4] == ["bundle", "exec", "pod", "install"]
    for attempt in range(1, 4):
        code, output = execute_command(command)
        if code == 0:
            return 0
        lookup_failure = (
            "Plugin [id: 'org.gradle.toolchains.foojay-resolver-convention', version: '1.0.0']"
            in output and "was not found in any of the following sources" in output
        )
        pod_download_failure = pod_install and (
            "CDN:" in output and "couldn't be downloaded" in output
            and re.search(r"Response:\s*(?:429|5\d\d)\b", output) is not None
        )
        if not (lookup_failure or pod_download_failure) or attempt == 3:
            return code
        dependency = "CocoaPods CDN download" if pod_download_failure else "Foojay 1.0.0 lookup"
        delay = attempt * 20
        print(f"{dependency} failed; retrying in {delay}s ({attempt + 1}/3).", flush=True)
        sleep(delay)
        if lookup_failure and not pod_install and "--refresh-dependencies" not in command:
            # Recheck a previously missing remote plugin rather than retaining
            # a cached resolution miss on the next Gradle invocation.
            command = [*command, "--refresh-dependencies"]
    raise AssertionError("Unreachable retry state")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("Usage: run-gradle-with-retry.py COMMAND [ARGS...]")
    raise SystemExit(run(sys.argv[1:]))
