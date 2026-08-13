import { expect, test } from "bun:test"
import { checkYtDlp } from "../src/yt-dlp"

test("reports a useful error when yt-dlp is missing", async () => {
  await expect(checkYtDlp("/definitely/missing/yt-dlp")).rejects.toThrow("yt-dlp was not found")
})
