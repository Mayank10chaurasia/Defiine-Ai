param(
    [string]$Region = $env:AWS_REGION,
    [string]$EndpointUrl = $env:DYNAMODB_ENDPOINT,
    [string]$Prefix = "interviewer_"
)

if ([string]::IsNullOrWhiteSpace($Region)) { $Region = "us-east-1" }

$endpointArg = @()
if (-not [string]::IsNullOrWhiteSpace($EndpointUrl)) {
    $endpointArg = @("--endpoint-url", $EndpointUrl)
    Write-Host "Targeting DynamoDB endpoint: $EndpointUrl (region: $Region)" -ForegroundColor Cyan
} else {
    Write-Host "Targeting AWS DynamoDB in region: $Region" -ForegroundColor Cyan
}

function Ensure-Table {
    param(
        [string]$TableName,
        [string[]]$AttrDefs,
        [string[]]$KeySchema
    )
    $fullName = "$Prefix$TableName"
    $null = aws dynamodb describe-table --table-name $fullName --region $Region @endpointArg 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] Table '$fullName' already exists." -ForegroundColor Green
        return
    }
    Write-Host "[CREATING] Table '$fullName'..." -ForegroundColor Yellow
    aws dynamodb create-table `
        --table-name $fullName `
        --attribute-definitions @AttrDefs `
        --key-schema @KeySchema `
        --billing-mode PAY_PER_REQUEST `
        --region $Region `
        @endpointArg | Out-Null

    if ($LASTEXITCODE -eq 0) {
        Write-Host "[CREATED] Table '$fullName'." -ForegroundColor Green
    } else {
        Write-Host "[FAILED] Could not create table '$fullName'." -ForegroundColor Red
        exit 1
    }
}

Ensure-Table -TableName "sessions" `
    -AttrDefs @("AttributeName=session_id,AttributeType=S") `
    -KeySchema @("AttributeName=session_id,KeyType=HASH")

Ensure-Table -TableName "turns" `
    -AttrDefs @("AttributeName=session_id,AttributeType=S", "AttributeName=turn_index,AttributeType=N") `
    -KeySchema @("AttributeName=session_id,KeyType=HASH", "AttributeName=turn_index,KeyType=RANGE")

Ensure-Table -TableName "telemetry" `
    -AttrDefs @("AttributeName=session_id,AttributeType=S", "AttributeName=timestamp_ms,AttributeType=N") `
    -KeySchema @("AttributeName=session_id,KeyType=HASH", "AttributeName=timestamp_ms,KeyType=RANGE")

Ensure-Table -TableName "templates" `
    -AttrDefs @("AttributeName=template_id,AttributeType=S") `
    -KeySchema @("AttributeName=template_id,KeyType=HASH")

Write-Host "`nAll DynamoDB tables verified!" -ForegroundColor Green
