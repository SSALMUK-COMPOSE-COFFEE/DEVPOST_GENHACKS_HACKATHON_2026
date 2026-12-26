import os

from playwright.sync_api import Browser, Page, expect, sync_playwright


BASE_URL = os.environ.get("BASE_URL", "http://localhost:5178")
SAMPLE = "Add CSV export for invoices"
TASK = "Update the welcome message"
PATCH = """diff --git a/src/welcome.ts b/src/welcome.ts
--- a/src/welcome.ts
+++ b/src/welcome.ts
@@ -1 +1 @@
-export const welcome = 'Hello'
+export const welcome = 'Welcome back'
"""


def check_width(page: Page, width: int) -> None:
    page.evaluate("document.fonts.ready")
    actual = page.evaluate("document.documentElement.scrollWidth")
    assert actual <= width, f"Page is {actual}px wide at {width}px"


def download_report(page: Page) -> str:
    with page.expect_download() as event:
        page.get_by_role("button", name="Export report").click()
    download = event.value
    assert download.suggested_filename.endswith(".md")
    return download.path().read_text(encoding="utf-8")


def review_sample(page: Page, width: int) -> None:
    diff = page.get_by_role("region", name="Unified diff")
    progress = page.get_by_role("progressbar", name="Review progress")
    expect(page.get_by_role("heading", level=1)).to_have_text(SAMPLE)
    expect(progress).to_have_attribute("value", "0")
    expect(diff).to_contain_text("role === 'member'")
    check_width(page, width)

    page.get_by_role("button", name="src/lib/csv.ts").click()
    expect(diff).to_contain_text("function invoicesToCsv")
    diff.get_by_role("button", name="tests/csv.test.ts").click()
    expect(diff).to_contain_text("escapes commas")
    page.get_by_role("button", name="Files", exact=True).click()
    page.get_by_role("button", name="ci.yml").click()
    expect(diff).to_contain_text("Skipping tests")
    page.get_by_role("button", name="View diff").click()
    page.get_by_role("button", name="Mark reviewed").click()
    page.get_by_label("Reviewer note").fill("Restore the test command")
    reviewed = page.get_by_role("button", name="Reviewed", exact=True)
    expect(reviewed).to_have_attribute("aria-pressed", "true")
    expect(progress).to_have_attribute("value", "1")
    page.get_by_role("button", name="Previous flagged file").click()
    expect(diff).to_contain_text("role === 'member'")
    page.get_by_role("button", name="Next flagged file").click()
    expect(reviewed).to_have_attribute("aria-pressed", "true")
    check_width(page, width)

    report = download_report(page)
    assert "1/5 files reviewed" in report
    assert "Restore the test command" in report
    assert "Broader role access" in report and "new line 4" in report
    assert "CI tests skipped" in report and "new line 12" in report
    assert "- [x] `.github/workflows/ci.yml`" in report
    assert "- [ ] `src/auth/permissions.ts`" in report
    reviewed.click()
    expect(progress).to_have_attribute("value", "0")
    page.get_by_role("button", name="Mark reviewed").click()


def import_trace(page: Page, width: int, mobile: bool) -> None:
    page.get_by_role("button", name="New trace").click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Original task").fill(TASK)
    diff = dialog.get_by_label("Git diff")
    submit = dialog.get_by_role("button", name="Review changes")
    if mobile:
        with page.expect_file_chooser() as event:
            dialog.get_by_role("button", name="Choose file").click()
        event.value.set_files(
            {"name": "welcome.patch", "mimeType": "text/plain", "buffer": PATCH.encode()}
        )
        expect(diff).to_have_value(PATCH)
    else:
        diff.fill("No changes here")
        submit.click()
        expect(dialog.get_by_role("alert")).to_be_visible()
        diff.fill(PATCH)
    check_width(page, width)
    submit.click()
    expect(dialog).to_be_hidden()
    task = page.get_by_role("heading", level=1)
    expect(task).to_have_text(TASK)
    expect(page.get_by_role("main")).to_contain_text("Welcome back")
    check_width(page, width)

    report = download_report(page)
    assert TASK in report and "0/1 file reviewed" in report
    assert ("welcome.patch" if mobile else "Pasted diff") in report
    assert "- [ ] `src/welcome.ts`" in report
    assert "permissions.ts" not in report
    assert "Restore the test command" not in report
    page.get_by_role("button", name="Load sample").click()
    expect(task).to_have_text(SAMPLE)
    expect(page.get_by_role("progressbar")).to_have_attribute("value", "0")


def run(browser: Browser, width: int, height: int, mobile: bool) -> None:
    page = browser.new_page(
        viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile
    )
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(error))
    try:
        page.goto(BASE_URL)
        review_sample(page, width)
        page.get_by_role("button", name="Edit task").click()
        page.get_by_label("Task description").fill("Only change `src/lib/csv.ts`")
        page.get_by_role("button", name="Recheck task").click()
        report = download_report(page)
        assert "1/5 files reviewed" in report
        assert report.count("Outside the requested paths") == 4
        check_width(page, width)
        import_trace(page, width, mobile)
        assert not errors, errors
        print(f"AgentTrace passed at {width}x{height}")
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright, playwright.chromium.launch() as chromium:
        run(chromium, 1440, 900, False)
        run(chromium, 390, 844, True)
