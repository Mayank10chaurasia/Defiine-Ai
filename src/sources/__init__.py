"""Document source adapters (Local filesystem and AWS DynamoDB)."""

from src.sources.base import DocumentSource, RawDocumentRecord
from src.sources.dynamodb_source import DynamoDBSource
from src.sources.local_source import LocalDirectorySource

__all__ = [
    "DocumentSource",
    "DynamoDBSource",
    "LocalDirectorySource",
    "RawDocumentRecord",
]
