import io
import hashlib
from typing import Dict, Any, Optional
import re
import zipfile
from pathlib import PurePath
import tiktoken
import PyPDF2
import docx
from PIL import Image
import pytesseract

from src.shared.logs import logger
from src.chat.constants import ModelsEnum
from src.config import settings

class DocumentProcessor:
    """
    Handles document text extraction, token counting, and content processing
    """
    
    def __init__(self):
        self.encoding = tiktoken.encoding_for_model(ModelsEnum.OPENAI_GPT.value)
        
        self.supported_types = {
            'application/pdf': self._extract_pdf_text,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': self._extract_docx_text,
            'text/plain': self._extract_text_file,
            'image/jpeg': self._extract_image_text,
            'image/png': self._extract_image_text
        }

        self.allowed_mime_by_extension = {
            '.pdf': {'application/pdf'},
            '.docx': {'application/vnd.openxmlformats-officedocument.wordprocessingml.document'},
            '.txt': {'text/plain'},
            '.png': {'image/png'},
            '.jpg': {'image/jpeg'},
            '.jpeg': {'image/jpeg'},
        }

        self._unsafe_filename_pattern = re.compile(r"[^a-zA-Z0-9._-]+")
    
    async def process_document(self, file_content: bytes, filename: str, mime_type: str) -> Dict[str, Any]:
        """
        Process uploaded document and extract metadata
        
        Args:
            file_content: Raw file bytes
            filename: Original filename
            mime_type: MIME type of the file
            
        Returns:
            Dictionary containing extracted text, token count, and metadata
        """
        try:
            validated_upload = self.validate_upload(file_content, filename, mime_type)

            extracted_text = await self._extract_text(file_content, validated_upload['mime_type'])
            
            if not extracted_text.strip():
                raise ValueError("No text content could be extracted from the document")
            
            token_count = self._count_tokens(extracted_text)
            
            content_hash = self._generate_content_hash(extracted_text)
            
            metadata = {
                'filename': validated_upload['filename'],
                'mime_type': validated_upload['mime_type'],
                'extension': validated_upload['extension'],
                'file_size': len(file_content),
                'token_count': token_count,
                'content_hash': content_hash,
                'character_count': len(extracted_text),
                'word_count': len(extracted_text.split()),
                'extracted_text': extracted_text
            }
            
            logger.info(f"Processed document {validated_upload['filename']}: {token_count} tokens, {len(extracted_text)} chars")
            
            return metadata
            
        except Exception as e:
            logger.error(f"Failed to process document {filename}: {e}")
            raise ValueError(f"Document processing failed: {str(e)}")

    def validate_upload(self, file_content: bytes, filename: str, declared_mime_type: Optional[str]) -> Dict[str, str]:
        safe_filename = self._sanitize_filename(filename)

        if not file_content:
            raise ValueError("File is empty")

        max_file_size = max(int(settings.max_file_size), 1)
        if len(file_content) > max_file_size:
            raise ValueError(f"File exceeds maximum allowed size of {max_file_size} bytes")

        extension = PurePath(safe_filename).suffix.lower()
        if not extension:
            raise ValueError("File extension is required")

        allowed_extensions = {
            self._normalize_extension(value)
            for value in settings.allowed_file_types
            if self._normalize_extension(value)
        }
        if extension not in allowed_extensions:
            allowed_sorted = ", ".join(sorted(allowed_extensions))
            raise ValueError(f"File extension '{extension}' is not allowed. Allowed: {allowed_sorted}")

        detected_mime = self._detect_mime_by_extension(file_content, extension)
        allowed_mimes = self.allowed_mime_by_extension.get(extension, set())
        if detected_mime not in allowed_mimes:
            raise ValueError(f"Detected content type '{detected_mime}' does not match extension '{extension}'")

        declared_mime = self._normalize_mime_type(declared_mime_type)
        if declared_mime and declared_mime not in allowed_mimes and declared_mime not in {
            'application/octet-stream',
            'binary/octet-stream',
        }:
            raise ValueError(
                f"Declared content type '{declared_mime}' does not match extension '{extension}'"
            )

        return {
            'filename': safe_filename,
            'extension': extension,
            'mime_type': detected_mime,
        }
    
    async def _extract_text(self, file_content: bytes, mime_type: str) -> str:
        """Extract text based on MIME type"""
        if mime_type not in self.supported_types:
            raise ValueError(f"Unsupported file type: {mime_type}")
        
        extractor = self.supported_types[mime_type]
        return await extractor(file_content)
    
    async def _extract_pdf_text(self, file_content: bytes) -> str:
        """Extract text from PDF"""
        try:
            pdf_file = io.BytesIO(file_content)
            pdf_reader = PyPDF2.PdfReader(pdf_file)
            
            text_parts = []
            for page in pdf_reader.pages:
                text = page.extract_text()
                if text.strip():
                    text_parts.append(text.strip())
            
            return '\n\n'.join(text_parts)
            
        except Exception as e:
            logger.error(f"PDF extraction failed: {e}")
            raise ValueError("Failed to extract text from PDF")
    
    async def _extract_docx_text(self, file_content: bytes) -> str:
        """Extract text from DOCX"""
        try:
            doc_file = io.BytesIO(file_content)
            doc = docx.Document(doc_file)
            
            text_parts = []
            for paragraph in doc.paragraphs:
                if paragraph.text.strip():
                    text_parts.append(paragraph.text.strip())
            
            return '\n\n'.join(text_parts)
            
        except Exception as e:
            logger.error(f"DOCX extraction failed: {e}")
            raise ValueError("Failed to extract text from DOCX")
    
    async def _extract_text_file(self, file_content: bytes) -> str:
        """Extract text from plain text file"""
        try:
            encodings = ['utf-8', 'utf-16', 'latin-1', 'cp1252']
            
            for encoding in encodings:
                try:
                    return file_content.decode(encoding)
                except UnicodeDecodeError:
                    continue
            
            raise ValueError("Could not decode text file with any supported encoding")
            
        except Exception as e:
            logger.error(f"Text file extraction failed: {e}")
            raise ValueError("Failed to extract text from file")
    
    async def _extract_image_text(self, file_content: bytes) -> str:
        """Extract text from image using OCR"""
        try:
            image = Image.open(io.BytesIO(file_content))
            
            extracted_text = pytesseract.image_to_string(image)
            
            if not extracted_text.strip():
                raise ValueError("No text found in image")
            
            return extracted_text.strip()
            
        except Exception as e:
            logger.error(f"Image OCR failed: {e}")
            raise ValueError("Failed to extract text from image")

    def _sanitize_filename(self, filename: str) -> str:
        base = PurePath((filename or '').replace('\\', '/')).name.strip()
        if not base or base in {'.', '..'}:
            raise ValueError('Invalid filename')

        extension = PurePath(base).suffix.lower()
        stem = base[:-len(extension)] if extension else base
        stem = self._unsafe_filename_pattern.sub('_', stem).strip(' ._-')
        if not stem:
            stem = 'document'

        max_len = 180
        if extension and len(stem) + len(extension) > max_len:
            stem = stem[: max_len - len(extension)]
        elif not extension and len(stem) > max_len:
            stem = stem[:max_len]

        safe = f"{stem}{extension}"
        return safe

    def _normalize_extension(self, value: Optional[str]) -> str:
        if not value:
            return ''
        normalized = value.strip().lower()
        if not normalized:
            return ''
        if not normalized.startswith('.'):
            normalized = f'.{normalized}'
        return normalized

    def _normalize_mime_type(self, value: Optional[str]) -> str:
        if not value:
            return ''
        mime = value.split(';', 1)[0].strip().lower()
        if mime == 'image/jpg':
            return 'image/jpeg'
        return mime

    def _detect_mime_by_extension(self, file_content: bytes, extension: str) -> str:
        if extension == '.pdf':
            if not file_content.startswith(b'%PDF-'):
                raise ValueError('Uploaded content is not a valid PDF file')
            return 'application/pdf'

        if extension == '.png':
            png_sig = b'\x89PNG\r\n\x1a\n'
            if len(file_content) < len(png_sig) or file_content[: len(png_sig)] != png_sig:
                raise ValueError('Uploaded content is not a valid PNG file')
            return 'image/png'

        if extension in {'.jpg', '.jpeg'}:
            if len(file_content) < 3 or file_content[0:3] != b'\xff\xd8\xff':
                raise ValueError('Uploaded content is not a valid JPEG file')
            return 'image/jpeg'

        if extension == '.docx':
            if not self._looks_like_docx(file_content):
                raise ValueError('Uploaded content is not a valid DOCX file')
            return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

        if extension == '.txt':
            if not self._looks_like_text(file_content):
                raise ValueError('Uploaded content is not a valid text file')
            return 'text/plain'

        raise ValueError(f'Unsupported file extension: {extension}')

    def _looks_like_docx(self, file_content: bytes) -> bool:
        if len(file_content) < 4 or file_content[:4] != b'PK\x03\x04':
            return False

        try:
            with zipfile.ZipFile(io.BytesIO(file_content)) as archive:
                names = {name.lower() for name in archive.namelist()}
                has_content_types = '[content_types].xml' in names
                has_word_content = any(name.startswith('word/') for name in names)
                return has_content_types and has_word_content
        except Exception:
            return False

    def _looks_like_text(self, file_content: bytes) -> bool:
        sample = file_content[:4096]
        if b'\x00' in sample:
            return False

        try:
            sample.decode('utf-8')
            return True
        except UnicodeDecodeError:
            pass

        printable = sum(1 for b in sample if b in {9, 10, 13} or 32 <= b <= 126)
        return bool(sample) and (printable / len(sample)) >= 0.9
    
    def _count_tokens(self, text: str) -> int:
        """Count tokens using tiktoken"""
        try:
            tokens = self.encoding.encode(text)
            return len(tokens)
        except Exception as e:
            logger.error(f"Token counting failed: {e}")
            return len(text.split()) * 1.3
    
    def _generate_content_hash(self, text: str) -> str:
        """Generate SHA-256 hash of content for deduplication"""
        return hashlib.sha256(text.encode('utf-8')).hexdigest()
    
    def chunk_text(self, text: str, chunk_size: int = 1000, overlap: int = 100) -> list[str]:
        """
        Split text into overlapping chunks for vector storage
        
        Args:
            text: Text to chunk
            chunk_size: Maximum tokens per chunk
            overlap: Token overlap between chunks
            
        Returns:
            List of text chunks
        """
        try:
            sentences = text.split('. ')
            chunks = []
            current_chunk = []
            current_tokens = 0
            
            for sentence in sentences:
                sentence_tokens = self._count_tokens(sentence)
                
                if current_tokens + sentence_tokens > chunk_size and current_chunk:
                    chunk_text = '. '.join(current_chunk)
                    chunks.append(chunk_text)
                    
                    overlap_sentences = current_chunk[-overlap//10:] if overlap > 0 else []
                    current_chunk = overlap_sentences + [sentence]
                    current_tokens = sum(self._count_tokens(s) for s in current_chunk)
                else:
                    current_chunk.append(sentence)
                    current_tokens += sentence_tokens
            
            if current_chunk:
                chunk_text = '. '.join(current_chunk)
                chunks.append(chunk_text)
            
            return chunks
            
        except Exception as e:
            logger.error(f"Text chunking failed: {e}")
            words = text.split()
            chunk_size_words = chunk_size // 1.3
            chunks = []
            
            for i in range(0, len(words), int(chunk_size_words)):
                chunk = ' '.join(words[i:i + int(chunk_size_words)])
                chunks.append(chunk)
            
            return chunks
