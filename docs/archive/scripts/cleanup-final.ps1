# Final Cleanup Script for Project Consolidation

# 1. Move files from python/r to python
$rFolder = Join-Path "python" "r"
if (Test-Path $rFolder) {
    Get-ChildItem $rFolder | Move-Item -Destination "python" -Force
    Remove-Item $rFolder -Recurse -Force
    Write-Output "Moved Python files to the correct location."
}

# 2. Deletions
$toDelete = @(
    "PBIGenieVisual_1",
    "PBIGenieVisual_removed",
    "cleanup_project.bat",
    "GoogleDriveSetup.exe"
)

foreach ($item in $toDelete) {
    if (Test-Path $item) {
        Remove-Item $item -Recurse -Force
        Write-Output "Deleted: $item"
    } else {
        Write-Output "Not found: $item (Skipping)"
    }
}

Write-Output "`nCleanup complete!"
