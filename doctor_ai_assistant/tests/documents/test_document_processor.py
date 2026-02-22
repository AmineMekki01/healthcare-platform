import os
import unittest

os.environ.setdefault("DATABASE_URL", "postgresql://user:pass@localhost:5432/db")
os.environ.setdefault("OPENAI_API_KEY", "test-key")
os.environ.setdefault("AWS_ACCESS_KEY_ID", "test")
os.environ.setdefault("AWS_SECRET_ACCESS_KEY", "test")
os.environ.setdefault("S3_BUCKET_NAME", "test-bucket")
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("ALLOWED_ORIGINS", '["http://localhost:3000"]')


class DocumentProcessorValidationTests(unittest.TestCase):
    def setUp(self) -> None:
        try:
            from src.config import settings
            from src.documents.document_processor import DocumentProcessor
        except ModuleNotFoundError as exc:
            raise unittest.SkipTest(f"optional dependency missing: {exc}")

        self.settings = settings
        self.processor = DocumentProcessor()
        self.original_max_file_size = self.settings.max_file_size

    def tearDown(self) -> None:
        if hasattr(self, "settings"):
            self.settings.max_file_size = self.original_max_file_size

    def test_validate_upload_allows_valid_pdf(self):
        content = b"%PDF-1.4\n1 0 obj\n"

        validated = self.processor.validate_upload(content, "report.pdf", "application/pdf")

        self.assertEqual(validated["extension"], ".pdf")
        self.assertEqual(validated["mime_type"], "application/pdf")
        self.assertEqual(validated["filename"], "report.pdf")

    def test_validate_upload_rejects_extension_mismatch(self):
        png_content = b"\x89PNG\r\n\x1a\n\x00\x00"

        with self.assertRaises(ValueError):
            self.processor.validate_upload(png_content, "malicious.pdf", "application/pdf")

    def test_validate_upload_rejects_oversized_payload(self):
        self.settings.max_file_size = 4

        with self.assertRaises(ValueError):
            self.processor.validate_upload(b"hello", "note.txt", "text/plain")


if __name__ == "__main__":
    unittest.main()
