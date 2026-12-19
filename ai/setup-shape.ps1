# Run with PowerShell 7 and Python 3.12 from the repository root.
param([string] $Python = ".venv/Scripts/python.exe")
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
Set-Location (Join-Path $PSScriptRoot "..")
$repo = 'models/Hunyuan3D-2'
$revision = 'f8db63096c8282cb27354314d896feba5ba6ff8a'
$weights = 'hunyuan3d-dit-v2-mini-turbo'
$url = "https://huggingface.co/tencent/Hunyuan3D-2mini/resolve/f90a0f7df7d5e6f71109cf333f6a95a0ae3194a6/$weights"

function Get-ShapeAsset([string] $Uri, [string] $File, [string] $Digest) {
    if (Test-Path -LiteralPath $File) {
        if ((Get-FileHash -LiteralPath $File).Hash -eq $Digest) { return }
        throw "Unexpected hash of existing file $File"
    }
    curl.exe -fLsS --retry 3 "$Uri" -o "$File.partial"
    if ((Get-FileHash -LiteralPath "$File.partial").Hash -ne $Digest) { throw "Checksum failed for $File" }
    Move-Item -LiteralPath "$File.partial" -Destination $File
}

New-Item -ItemType Directory -Force "models/$weights" | Out-Null
if (!(Test-Path -LiteralPath $repo)) {
    git clone --filter=blob:none --sparse --no-checkout https://github.com/Tencent-Hunyuan/Hunyuan3D-2.git $repo
    git -C $repo sparse-checkout set hy3dgen
    git -C $repo checkout --detach $revision
}
if ((git -C $repo rev-parse HEAD) -ne $revision) { throw "Check $repo revision. Expected $revision" }
$py = 'models/shape-env/Scripts/python.exe'
if (!(Test-Path $py)) { & $Python -m venv models/shape-env }
& $py -m pip install --index-url https://download.pytorch.org/whl/cu128 torch==2.8.0 torchvision==0.23.0
& $py -m pip install -r ai/shape-requirements.txt
Get-ShapeAsset "$url/model.fp16.safetensors" "models/$weights/model.fp16.safetensors" 'BDBCEF30DD0149A281E17D5B5B1FDAD1122C904E098A42F3100E04E03C247BC4'
Get-ShapeAsset "$url/config.yaml" "models/$weights/config.yaml" 'BE28205844DA01BD5D3C5BA5160F5886FB9765D542483F9D12BDA8F17324DB5E'
Get-ShapeAsset 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx' 'models/isnet-general-use.onnx' '60920E99C45464F2BA57BEE2AD08C919A52BBF852739E96947FBB4358C0D964A'
& $py -c "import torch; assert torch.cuda.is_available(), 'CUDA required'; print(torch.cuda.get_device_name(0))"
