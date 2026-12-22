"""Manual receipt upload and protected read on disposable frontend/backend."""
from io import BytesIO
from os import environ, getenv
from pathlib import Path
from runpy import run_path

from PIL import Image
from playwright.sync_api import expect, sync_playwright

suite = run_path(str(Path(__file__).with_name("browser.py")))
base = suite["BASE"]
evidence = Path(environ["TRIPPLAN_QA_EVIDENCE"])
expect.set_options(timeout=20000)

with BytesIO() as buffer:
    with Image.new("RGB", (24, 16), "green") as photo:
        photo.save(buffer, "GIF")
    gif = buffer.getvalue()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ["TRIPPLAN_CHROMIUM_PATH"],
                                 args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, height in ((1280, 720), (390, 844)):
        if getenv("TRIPPLAN_RECEIPT_VIEWPORT", str(width)) != str(width):
            continue
        mobile = width < 500
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=mobile,
                                  reduced_motion="reduce", locale="vi-VN")
        ctx.add_init_script("localStorage.setItem('tripplan-language','vi')")
        page = ctx.new_page()
        page.set_default_timeout(45000)
        api = suite["sign_in"](pw, page, {"sign_in": "Đăng nhập", "password": "Mật khẩu"})
        try:
            created = api.post(base + "/api/trips", data={
                "title": "Hóa đơn mẫu · 4 ngày", "startDate": "2026-07-18", "endDate": "2026-07-21",
            })
            assert created.ok
            trip = created.json()
            path = "/trips/" + trip["id"]
            endpoint = base + "/api" + path
            assert api.post(endpoint + "/members", data={"name": "An", "expectedRevision": trip["revision"]}).ok
            page.goto(base + path, wait_until="domcontentloaded")
            page.get_by_role("link", name="Chi phí", exact=True).click()
            expect(page.locator("#finance-heading")).to_be_visible()
            page.get_by_role("button", name="Thêm khoản chi", exact=True).click()
            dialog = page.get_by_role("dialog")
            file = dialog.get_by_label("Ảnh hóa đơn", exact=True)
            expect(dialog.get_by_text("Chọn ảnh", exact=True)).to_be_visible()
            page.screenshot(path=evidence / f"receipt-picker-{width}.png", animations="disabled")
            dialog.get_by_label("Nội dung", exact=True).fill("Vé tham quan")
            dialog.get_by_label("Số tiền (VND)", exact=True).fill("45000")
            dialog.get_by_label("Người thanh toán", exact=True).select_option(label="An")
            save = dialog.get_by_role("button", name="Lưu khoản chi", exact=True)
            file.set_input_files({"name": "sample.txt", "mimeType": "text/plain", "buffer": b"sample"})
            expect(dialog.get_by_role("alert")).to_be_visible()
            expect(save).to_be_disabled()
            dialog.get_by_role("button", name="Bỏ ảnh đã chọn", exact=True).click()
            expect(save).to_be_enabled()
            file.set_input_files({"name": "sample.gif", "mimeType": "image/gif", "buffer": gif})
            expect(dialog.get_by_text("sample.gif", exact=True)).to_be_visible()
            with page.expect_response(lambda response: response.url == endpoint + "/expenses"
                                      and response.request.method == "POST", timeout=45000) as saved:
                save.click()
            assert saved.value.status == 201
            expense = saved.value.json()["finance"]["expenses"][0]
            assert expense["title"] == "Vé tham quan" and expense["amount"] == "45000"
            expect(dialog).to_have_count(0)
            attachment = api.get(endpoint + "/attachments").json()
            assert attachment[0]["expenseId"] == expense["id"] and attachment[0]["mimeType"] == "image/png"
            receipt = page.get_by_role("button", name="Hóa đơn: Vé tham quan", exact=True).filter(visible=True)
            expect(receipt).to_be_visible()
            receipt.click()
            image = dialog.get_by_role("img", name="Vé tham quan · 1")
            expect(image).to_be_visible()
            assert image.evaluate("element => element.complete && element.naturalWidth === 24")
            page.screenshot(path=evidence / f"receipt-view-{width}.png", animations="disabled")
            page.keyboard.press("Escape")
            expect(dialog).to_have_count(0)
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        finally:
            api.dispose()
            ctx.close()
        print(f"PASS real expense receipt picker and protected read {width}×{height}", flush=True)
