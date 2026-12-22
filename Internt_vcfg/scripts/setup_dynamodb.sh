#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
ENDPOINT_URL="${DYNAMODB_ENDPOINT:-}"
PREFIX="${DYNAMODB_TABLE_PREFIX:-interviewer_}"

ENDPOINT_ARG=()
if [[ -n "$ENDPOINT_URL" ]]; then
  ENDPOINT_ARG=(--endpoint-url "$ENDPOINT_URL")
  echo "Targeting DynamoDB endpoint: $ENDPOINT_URL (region: $REGION)"
else
  echo "Targeting AWS DynamoDB in region: $REGION"
fi

ensure_table() {
  local name="$1"
  local attr_defs="$2"
  local key_schema="$3"
  local full_name="${PREFIX}${name}"

  if aws dynamodb describe-table --table-name "$full_name" --region "$REGION" "${ENDPOINT_ARG[@]}" >/dev/null 2>&1; then
    echo "[OK] Table '$full_name' already exists."
    return
  fi

  echo "[CREATING] Table '$full_name'..."
  aws dynamodb create-table \
    --table-name "$full_name" \
    --attribute-definitions $attr_defs \
    --key-schema $key_schema \
    --billing-mode PAY_PER_REQUEST \
    --region "$REGION" \
    "${ENDPOINT_ARG[@]}" >/dev/null
  echo "[CREATED] Table '$full_name'."
}

ensure_table "sessions" "AttributeName=session_id,AttributeType=S" "AttributeName=session_id,KeyType=HASH"
ensure_table "turns" "AttributeName=session_id,AttributeType=S AttributeName=turn_index,AttributeType=N" "AttributeName=session_id,KeyType=HASH AttributeName=turn_index,KeyType=RANGE"
ensure_table "telemetry" "AttributeName=session_id,AttributeType=S AttributeName=timestamp_ms,AttributeType=N" "AttributeName=session_id,KeyType=HASH AttributeName=timestamp_ms,KeyType=RANGE"
ensure_table "templates" "AttributeName=template_id,AttributeType=S" "AttributeName=template_id,KeyType=HASH"

echo "All DynamoDB tables verified!"
