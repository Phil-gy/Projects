$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$repositoryRoot = [IO.Path]::GetFullPath((Join-Path $projectRoot '..\..'))
if (-not (Test-Path -LiteralPath (Join-Path $repositoryRoot '.git'))) {
    throw 'Expected the Projects Git repository two levels above recipe_collector.'
}
$workflowDirectory = Join-Path $repositoryRoot '.github\workflows'
$destination = Join-Path $workflowDirectory 'recipe-checks.yml'
if (Test-Path -LiteralPath $destination) { throw 'Workflow already exists; review it before replacing it.' }
New-Item -ItemType Directory -Path $workflowDirectory -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'recipe-checks.yml') -Destination $destination
Write-Output 'Installed .github/workflows/recipe-checks.yml. Review and commit that file with the project.'
