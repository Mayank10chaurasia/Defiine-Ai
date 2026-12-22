"""AWS DynamoDB source adapter for resumes and job descriptions."""

from __future__ import annotations

import base64
from typing import Any

import boto3
from boto3.dynamodb.types import Binary

from src.sources.base import DocumentSource, RawDocumentRecord


class DynamoDBSource(DocumentSource):
    """
    Retrieves raw resumes or job descriptions from an AWS DynamoDB table
    and persists the extracted structured JSON back to DynamoDB.

    Expected DynamoDB item attributes (flexible):
      - Primary key: `key_name` (e.g. "resume_id" or "job_id")
      - Content (one of):
          1. `file_bytes` (Binary) or `file_base64` (str) + `filename` (str, e.g. "cv.pdf")
          2. `raw_text` / `text` / `description` (str) -> treated as .txt
          3. `s3_bucket` + `s3_key` (str) -> fetched from S3 automatically
    """

    def __init__(
        self,
        table_name: str,
        key_name: str = "id",
        region_name: str = "us-east-1",
        endpoint_url: str | None = None,
    ) -> None:
        self.table_name = table_name
        self.key_name = key_name
        self.region_name = region_name
        self.endpoint_url = endpoint_url
        self._dynamodb = boto3.resource(
            "dynamodb", region_name=region_name, endpoint_url=endpoint_url
        )
        self._table = self._dynamodb.Table(table_name)
        self._s3 = None

    def list_ids(self) -> list[str]:
        """Scan table keys (suitable for small/medium batches; use pagination in large tables)."""
        ids: list[str] = []
        response = self._table.scan(ProjectionExpression=self.key_name)
        for item in response.get("Items", []):
            if self.key_name in item:
                ids.append(str(item[self.key_name]))
        while "LastEvaluatedKey" in response:
            response = self._table.scan(
                ProjectionExpression=self.key_name,
                ExclusiveStartKey=response["LastEvaluatedKey"],
            )
            for item in response.get("Items", []):
                if self.key_name in item:
                    ids.append(str(item[self.key_name]))
        return ids

    def get_by_id(self, doc_id: str) -> RawDocumentRecord:
        response = self._table.get_item(Key={self.key_name: doc_id})
        item = response.get("Item")
        if not item:
            raise KeyError(f"Item '{doc_id}' not found in DynamoDB table '{self.table_name}'.")

        filename = str(item.get("filename") or f"{doc_id}.txt")
        content_bytes = self._extract_bytes(item, doc_id)

        metadata = {
            k: v
            for k, v in item.items()
            if k not in {"file_bytes", "file_base64", "raw_text", "text", "description"}
        }
        return RawDocumentRecord(
            source_id=doc_id,
            filename=filename,
            content_bytes=content_bytes,
            metadata=metadata,
        )

    def save_extracted_json(self, doc_id: str, payload: dict[str, Any]) -> str:
        """Update the DynamoDB item with `extracted_json`."""
        self._table.update_item(
            Key={self.key_name: doc_id},
            UpdateExpression="SET extracted_json = :val",
            ExpressionAttributeValues={":val": payload},
        )
        return f"dynamodb://{self.table_name}/{doc_id}"

    def _extract_bytes(self, item: dict[str, Any], doc_id: str) -> bytes:
        if "file_bytes" in item and item["file_bytes"] is not None:
            raw = item["file_bytes"]
            return bytes(raw.value) if isinstance(raw, Binary) else bytes(raw)

        if "file_base64" in item and item["file_base64"]:
            return base64.b64decode(item["file_base64"])

        if "s3_bucket" in item and "s3_key" in item:
            if self._s3 is None:
                self._s3 = boto3.client("s3", region_name=self.region_name)
            obj = self._s3.get_object(Bucket=item["s3_bucket"], Key=item["s3_key"])
            return obj["Body"].read()

        for text_field in ("raw_text", "text", "description", "content"):
            if text_field in item and item[text_field]:
                return str(item[text_field]).encode("utf-8")

        raise ValueError(
            f"DynamoDB item '{doc_id}' in '{self.table_name}' has no file_bytes, "
            "file_base64, s3_bucket/s3_key, or raw_text."
        )
