// Flutter validation tools. The Edge runtime has no Flutter SDK, so the
// authoritative analyze/test/build run happens in the GitHub workflow. These
// tools tell the model to finish instead of waiting on a local toolchain.

export function flutterValidateTool(): Record<string, unknown> {
  return {
    deferred: true,
    message:
      "Validation runs in the cloud build (flutter analyze, flutter test, APK). " +
      "Do not wait for it here: finish the files and call done_native.",
  };
}
