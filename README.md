# Folia Reader

A static PDF and image reader with English and Arabic OCR, page turns, bookmarks, notes, highlighting, speech, QR and barcode scanning, and links to QuillBot and Google Translate.

## GitHub setup

Extract the archive. Upload its contents to the repository root, keeping the standard_fonts folder intact. The index.html file belongs at the root. No build step is required.

For local testing, run `python3 -m http.server 8000` in this directory and visit http://localhost:8000. Use HTTPS when hosting online.

## Privacy

Books and reading progress stay in browser storage for the current origin. They are separate on different websites and devices. The included practice PDF is a sample. Review text before sharing it with external services.

Third-party notices are in notices.txt and standard_fonts.
