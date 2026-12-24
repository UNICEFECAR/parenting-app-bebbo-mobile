import contextlib
import io
import runpy
import unittest

run_gradle = runpy.run_path("scripts/run-gradle-with-retry.py")["run"]
LOOKUP_FAILURE = (
    "Plugin [id: 'org.gradle.toolchains.foojay-resolver-convention', version: '1.0.0'] "
    "was not found in any of the following sources"
)
POD_RATE_LIMIT = (
    "[!] CDN: trunk URL couldn't be downloaded: https://example.invalid/spec.json\n"
    "Response: 429 429: Too Many Requests"
)


class GradleRetry(unittest.TestCase):
    def invoke(self, outcomes, command=None):
        calls = []
        waits = []

        def execute(command):
            calls.append(command)
            return outcomes[len(calls) - 1]

        with contextlib.redirect_stdout(io.StringIO()):
            code = run_gradle(command or ["gradle", "verify"], execute, waits.append)
        return code, calls, waits

    def test_success_never_retries(self):
        code, calls, waits = self.invoke([(0, "BUILD SUCCESSFUL")])
        self.assertEqual((code, len(calls), waits), (0, 1, []))

    def test_only_observed_lookup_failure_can_recover(self):
        code, calls, waits = self.invoke([(1, LOOKUP_FAILURE), (0, "BUILD SUCCESSFUL")])
        self.assertEqual((code, len(calls), waits), (0, 2, [20]))
        self.assertEqual(calls[0], ["gradle", "verify"])
        self.assertEqual(calls[1], ["gradle", "verify", "--refresh-dependencies"])

    def test_persistent_lookup_failure_remains_a_failure(self):
        code, calls, waits = self.invoke([(1, LOOKUP_FAILURE)] * 3)
        self.assertEqual((code, len(calls), waits), (1, 3, [20, 40]))
        self.assertEqual(calls[2].count("--refresh-dependencies"), 1)

    def test_cocoapods_rate_limit_recovers_without_changing_deployment_command(self):
        command = ["bundle", "exec", "pod", "install", "--deployment"]
        code, calls, waits = self.invoke([(1, POD_RATE_LIMIT), (0, "Installed")], command)
        self.assertEqual((code, len(calls), waits), (0, 2, [20]))
        self.assertEqual(calls, [command, command])

    def test_persistent_cocoapods_download_failure_still_fails(self):
        command = ["bundle", "exec", "pod", "install", "--deployment"]
        code, calls, waits = self.invoke([(1, POD_RATE_LIMIT)] * 3, command)
        self.assertEqual((code, len(calls), waits), (1, 3, [20, 40]))

    def test_cocoapods_server_errors_are_retried_but_validation_errors_are_not(self):
        command = ["bundle", "exec", "pod", "install", "--deployment"]
        code, calls, waits = self.invoke([(1, POD_RATE_LIMIT.replace("429", "503")), (0, "Installed")], command)
        self.assertEqual((code, len(calls), waits), (0, 2, [20]))
        for error in ("Podfile.lock checksums differ", "Unable to find a specification",
                      "CDN: trunk URL couldn't be downloaded: Response: 404 Not Found",
                      "The sandbox is not in sync with the Podfile.lock"):
            with self.subTest(error=error):
                code, calls, waits = self.invoke([(1, error)], command)
                self.assertEqual((code, len(calls), waits), (1, 1, []))

    def test_compilation_test_and_other_lookup_errors_are_not_retried(self):
        for message in ("Compilation failed", "There were failing tests",
                        "Plugin [id: 'unknown'] was not found in any of the following sources"):
            with self.subTest(message=message):
                code, calls, waits = self.invoke([(2, message)])
                self.assertEqual((code, len(calls), waits), (2, 1, []))
