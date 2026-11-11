#Requires -Version 5.1
<#
.SYNOPSIS
    Windows 11 Developer Cleanup Utility
.DESCRIPTION
    Aggressively cleans temporary files, caches, logs, and developer junk
    from a Windows 11 system in a single run while remaining safe for
    normal usage. Skips locked files, never touches personal documents,
    and produces a detailed summary of reclaimed disk space.
.PARAMETER DryRun
    Performs a full scan and reports how much space WOULD be freed,
    but does not delete anything.
.PARAMETER VerboseLog
    Prints every file/folder action (very chatty).
.PARAMETER IncludeNodeModules
    Also remove node_modules folders found during the project scan.
    You will be prompted for confirmation unless -SkipConfirmation is set.
.PARAMETER SkipConfirmation
    Skip the initial confirmation prompt and any node_modules prompts.
    Useful for scheduled tasks.
.PARAMETER ScanPaths
    Override the default list of folders to recursively scan for
    developer artifacts (.next, dist, build, .cache, node_modules).
.PARAMETER NoDocker
    Skip Docker cleanup even if Docker is installed.
.PARAMETER NoAICache
    Skip the AI tool cache cleanup (Claude, Cursor, DeepSeek, OpenCode,
    VS Code, Windsurf, etc.).
.PARAMETER IncludeAIHistory
    Also delete AI tool chat/session history (OpenCode session database
    and snapshots, Claude Code transcripts and file history). This can
    free many GB but the history is gone for good. You will be prompted
    for confirmation unless -SkipConfirmation is set.
.PARAMETER LogPath
    Custom path for the timestamped log file.
.EXAMPLE
    .\cleanup.ps1
    Standard interactive cleanup.
.EXAMPLE
    .\cleanup.ps1 -DryRun -VerboseLog
    Preview every action without deleting anything.
.EXAMPLE
    .\cleanup.ps1 -IncludeNodeModules -SkipConfirmation
    Unattended deep cleanup including node_modules folders.
.NOTES
    Author : Reverb Solution
    Copyright (c) Reverb Solution. All rights reserved.
    Target : Windows 11 (PowerShell 5.1+)
#>

[CmdletBinding()]
param(
    [switch]$DryRun,
    [switch]$VerboseLog,
    [switch]$IncludeNodeModules,
    [switch]$SkipConfirmation,
    [string[]]$ScanPaths,
    [switch]$NoDocker,
    [switch]$NoAICache,
    [switch]$IncludeAIHistory,
    [string]$LogPath,
    # --- Used by the desktop app (Sweep) -----------------------------------
    # AppMode: emit machine-readable JSON events on stdout instead of the
    # coloured console UI, never prompt, and never self-elevate.
    [switch]$AppMode,
    # Skip: phase keys to skip. Any of:
    #   system, update, recycle, browsers, devtools, ai, projects, docker
    [string[]]$Skip,
    # ProtectPaths: folders that must survive even if they live inside a
    # cleaned location (e.g. the app's own unpack folder under %TEMP%).
    [string[]]$ProtectPaths
)

$ErrorActionPreference = 'Continue'
$ProgressPreference    = 'Continue'

# powershell.exe -File passes "a,b" as ONE string - normalise list params.
function Split-ListParam {
    param([string[]]$Value)
    if (-not $Value) { return @() }
    return @($Value | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().Trim('"') } | Where-Object { $_ })
}
$ScanPaths    = Split-ListParam $ScanPaths
$Skip         = Split-ListParam $Skip
$ProtectPaths = @(Split-ListParam $ProtectPaths | ForEach-Object { $_.TrimEnd('\') })

if ($AppMode) {
    $SkipConfirmation   = $true
    $ProgressPreference = 'SilentlyContinue'
    try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch {}
}

$Script:CurrentPhase = ''

# Emit one JSON event line for the desktop app. No-op in console mode.
function Send-AppEvent {
    param([Parameter(Mandatory)] [System.Collections.IDictionary]$Data)
    if (-not $AppMode) { return }
    try { [Console]::Out.WriteLine('@@' + ($Data | ConvertTo-Json -Compress -Depth 6)) } catch {}
}

# ---------------------------------------------------------------------------
# 0.  ADMINISTRATOR ELEVATION
# ---------------------------------------------------------------------------
# If the script is not already running as Administrator, relaunch itself
# elevated. All original arguments are forwarded so behaviour is preserved.
function Test-IsAdmin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    $pr = New-Object Security.Principal.WindowsPrincipal($id)
    return $pr.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not $AppMode -and -not (Test-IsAdmin)) {
    Write-Host "[!] Administrator privileges required. Relaunching elevated..." -ForegroundColor Yellow
    $argList = @('-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$PSCommandPath`"")
    foreach ($kv in $PSBoundParameters.GetEnumerator()) {
        if ($kv.Value -is [switch] -and $kv.Value.IsPresent) {
            $argList += "-$($kv.Key)"
        } elseif ($kv.Value -is [string[]]) {
            $argList += "-$($kv.Key)"
            $argList += ($kv.Value -join ',')
        } elseif ($kv.Value) {
            $argList += "-$($kv.Key)"
            $argList += "`"$($kv.Value)`""
        }
    }
    try {
        Start-Process -FilePath 'powershell.exe' -ArgumentList $argList -Verb RunAs -ErrorAction Stop
    } catch {
        Write-Host "[X] Elevation cancelled or failed. Exiting." -ForegroundColor Red
    }
    exit
}

# ---------------------------------------------------------------------------
# 1.  GLOBAL STATE & CONFIGURATION
# ---------------------------------------------------------------------------
$Script:StartTime  = Get-Date
$Script:Timestamp  = $Script:StartTime.ToString('yyyyMMdd_HHmmss')

if (-not $LogPath) {
    $logDir   = Join-Path $env:TEMP 'WinCleanupLogs'
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
    $LogPath  = Join-Path $logDir "cleanup_$Script:Timestamp.log"
}

# Aggregate stats per section. Each entry: @{ Bytes; Files; Errors }
$Script:Report = [ordered]@{}

# Tracks already-processed folders so the same path is never cleaned twice
# in a single run (e.g. $env:TEMP == $env:LOCALAPPDATA\Temp on most setups).
$Script:ProcessedPaths = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

# Discover every LOCAL FIXED disk (DriveType 3). Network/removable drives are
# excluded so we never reach across the network or onto USB sticks.
function Get-FixedDrives {
    $roots = @()
    # Fast path: ask .NET directly (no WMI round-trip).
    try {
        $roots = @([System.IO.DriveInfo]::GetDrives() |
                   Where-Object { $_.DriveType -eq [System.IO.DriveType]::Fixed -and $_.IsReady } |
                   ForEach-Object { $_.RootDirectory.FullName })
    } catch { $roots = @() }
    if (-not $roots) {
        try {
            $roots = Get-CimInstance -ClassName Win32_LogicalDisk -Filter 'DriveType=3' -ErrorAction Stop |
                     ForEach-Object { ($_.DeviceID + '\') }
        } catch {
            $roots = Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue |
                     Where-Object { $null -ne $_.Free -and $_.Root -match '^[A-Za-z]:\\$' } |
                     ForEach-Object { $_.Root }
        }
    }
    if (-not $roots) { $roots = @("$env:SystemDrive\") }
    return @($roots | Sort-Object -Unique)
}

$Script:FixedDrives = Get-FixedDrives
# Where Windows actually lives - asked from the OS, never assumed to be C:.
$Script:WinDir = [Environment]::GetFolderPath('Windows')
if (-not $Script:WinDir) { $Script:WinDir = $env:WINDIR }
$Script:SystemDrive = [System.IO.Path]::GetPathRoot($Script:WinDir)   # e.g. 'C:\' or 'E:\'

# ---------------------------------------------------------------------------
# 2.  UI / LOGGING HELPERS
# ---------------------------------------------------------------------------
function Write-Log {
    param(
        [Parameter(Mandatory)] [string]$Message,
        [ValidateSet('INFO','WARN','ERROR','OK','DEBUG','SECTION')]
        [string]$Level = 'INFO',
        [switch]$NoConsole
    )
    $stamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    $line  = "[$stamp] [$Level] $Message"
    try {
        if (-not $Script:LogWriter) {
            $Script:LogWriter = New-Object System.IO.StreamWriter($LogPath, $true, (New-Object System.Text.UTF8Encoding $false))
            $Script:LogWriter.AutoFlush = $true
        }
        $Script:LogWriter.WriteLine($line)
    } catch {}

    if ($NoConsole) { return }
    if ($Level -eq 'DEBUG' -and -not $VerboseLog) { return }

    if ($AppMode) {
        Send-AppEvent @{ t = 'log'; level = $Level; msg = $Message }
        return
    }

    $color = switch ($Level) {
        'INFO'    { 'Gray' }
        'WARN'    { 'Yellow' }
        'ERROR'   { 'Red' }
        'OK'      { 'Green' }
        'DEBUG'   { 'DarkGray' }
        'SECTION' { 'Cyan' }
    }
    Write-Host $line -ForegroundColor $color
}

function Write-Banner {
    if ($AppMode) { return }
    $banner = @'
+-------------------------------------------------------------+
|        WINDOWS 11 DEVELOPER CLEANUP UTILITY                 |
|        Aggressive. Safe. Single-click.                      |
+-------------------------------------------------------------+
'@
    Write-Host ""
    Write-Host $banner -ForegroundColor Cyan
    Write-Host ""
    Write-Host ("  Mode      : " + $(if ($DryRun) { 'DRY-RUN (nothing will be deleted)' } else { 'LIVE' })) -ForegroundColor $(if ($DryRun) { 'Yellow' } else { 'Green' })
    Write-Host ("  Verbose   : " + $VerboseLog)                  -ForegroundColor Gray
    Write-Host ("  NodeMods  : " + $IncludeNodeModules)          -ForegroundColor Gray
    Write-Host ("  AI cache  : " + (-not $NoAICache) + "   AI history: " + $IncludeAIHistory) -ForegroundColor Gray
    Write-Host ("  Drives    : " + ($Script:FixedDrives -join '  ')) -ForegroundColor Gray
    Write-Host ("  Log file  : " + $LogPath)                     -ForegroundColor Gray
    Write-Host ("  Started   : " + $Script:StartTime)            -ForegroundColor Gray
    Write-Host ""
}

function Write-Section {
    param([string]$Title)
    if ($AppMode) {
        Send-AppEvent @{ t = 'section'; phase = $Script:CurrentPhase; title = $Title }
        Write-Log -Message $Title -Level SECTION -NoConsole
        return
    }
    $bar = ('=' * 63)
    Write-Host ""
    Write-Host $bar               -ForegroundColor DarkCyan
    Write-Host (" >> $Title")     -ForegroundColor Cyan
    Write-Host $bar               -ForegroundColor DarkCyan
    Write-Log -Message $Title -Level SECTION -NoConsole
}

function Format-Size {
    param([double]$Bytes)
    if ($Bytes -ge 1TB) { return "{0:N2} TB" -f ($Bytes / 1TB) }
    if ($Bytes -ge 1GB) { return "{0:N2} GB" -f ($Bytes / 1GB) }
    if ($Bytes -ge 1MB) { return "{0:N2} MB" -f ($Bytes / 1MB) }
    if ($Bytes -ge 1KB) { return "{0:N2} KB" -f ($Bytes / 1KB) }
    return "$Bytes B"
}

# Free space (bytes) for a single drive root like 'C:\'.
function Get-DriveFree {
    param([string]$Root)
    try { return [int64](New-Object System.IO.DriveInfo($Root)).AvailableFreeSpace } catch { return 0 }
}

# Snapshot of free space across every fixed drive: @{ 'C:\' = bytes; ... }
function Get-DriveFreeSnapshot {
    $snap = [ordered]@{}
    foreach ($root in $Script:FixedDrives) { $snap[$root] = Get-DriveFree -Root $root }
    return $snap
}

# Combined free space across all fixed drives.
function Get-FreeSpace {
    $total = 0
    foreach ($root in $Script:FixedDrives) { $total += Get-DriveFree -Root $root }
    return [int64]$total
}

# Discover every real user profile on this PC. The registry is the source of
# truth (it knows about profiles relocated to other drives or renamed
# folders); the classic <drive>\Users layout is only a fallback.
function Get-AllUserProfileDirs {
    if ($Script:ProfileDirs) { return $Script:ProfileDirs }
    $dirs = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

    try {
        Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList' -ErrorAction Stop |
            Where-Object { $_.PSChildName -match '^S-1-(5-21|12-1)-' } |      # local, domain and Entra ID accounts
            ForEach-Object {
                $p = (Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue).ProfileImagePath
                if ($p) {
                    $p = [Environment]::ExpandEnvironmentVariables($p).TrimEnd('\')
                    if ([System.IO.Directory]::Exists($p)) { [void]$dirs.Add($p) }
                }
            }
    } catch {}

    if ($env:USERPROFILE -and [System.IO.Directory]::Exists($env:USERPROFILE)) { [void]$dirs.Add($env:USERPROFILE.TrimEnd('\')) }

    foreach ($root in $Script:FixedDrives) {
        $usersPath = Join-Path $root 'Users'
        if ([System.IO.Directory]::Exists($usersPath)) {
            Get-ChildItem $usersPath -Directory -Force -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -notin @('Public','Default','Default User','All Users') -and
                               (Test-Path -LiteralPath (Join-Path $_.FullName 'AppData')) } |
                ForEach-Object { [void]$dirs.Add($_.FullName) }
        }
    }

    $Script:ProfileDirs = @($dirs | Sort-Object)
    return $Script:ProfileDirs
}

# --- Protected locations ----------------------------------------------------
# Exact folders that are never deleted themselves (their known cache
# subfolders may still be cleaned).
$Script:CriticalSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
# Personal folders: these and EVERYTHING beneath them are off limits.
$Script:PersonalPaths = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

foreach ($p in @(
        $Script:WinDir,
        (Join-Path $Script:WinDir 'System32'), (Join-Path $Script:WinDir 'SysWOW64'),
        (Join-Path $Script:WinDir 'WinSxS'),   (Join-Path $Script:WinDir 'Boot'),
        (Join-Path $Script:WinDir 'Fonts'),
        [Environment]::GetFolderPath('ProgramFiles'), [Environment]::GetFolderPath('ProgramFilesX86'),
        $env:ProgramW6432, [Environment]::GetFolderPath('CommonApplicationData'))) {
    if ($p) { [void]$Script:CriticalSet.Add($p.TrimEnd('\')) }
}
foreach ($prof in (Get-AllUserProfileDirs)) { [void]$Script:CriticalSet.Add($prof) }

# The current user's real Documents/Pictures/Videos/Music - asked from the
# shell, so folders redirected to another drive or to OneDrive are covered.
foreach ($known in @('MyDocuments','MyPictures','MyVideos','MyMusic')) {
    try { $p = [Environment]::GetFolderPath($known) } catch { $p = $null }
    if ($p) { [void]$Script:PersonalPaths.Add($p.TrimEnd('\')) }
}
# ...and the default-location equivalents for every profile on the PC.
foreach ($prof in (Get-AllUserProfileDirs)) {
    foreach ($sub in @('Documents','Pictures','Videos','Music')) { [void]$Script:PersonalPaths.Add((Join-Path $prof $sub)) }
    Get-ChildItem -LiteralPath $prof -Directory -Filter 'OneDrive*' -Force -ErrorAction SilentlyContinue | ForEach-Object {
        foreach ($sub in @('Documents','Pictures','Videos','Music')) { [void]$Script:PersonalPaths.Add((Join-Path $_.FullName $sub)) }
    }
}
foreach ($p in $Script:PersonalPaths) { [void]$Script:CriticalSet.Add($p) }

# ---------------------------------------------------------------------------
# 3.  CORE SAFE-DELETE ENGINE
# ---------------------------------------------------------------------------
function Test-IsCriticalPath {
    param([string]$Path)
    if (-not $Path) { return $true }
    try { $resolved = [System.IO.Path]::GetFullPath($Path).TrimEnd('\') } catch { $resolved = $Path.TrimEnd('\') }

    if ($resolved -match '^[A-Za-z]:$') { return $true }                 # a bare drive root
    if ($Script:CriticalSet.Contains($resolved)) { return $true }
    foreach ($personal in $Script:PersonalPaths) {
        if ($resolved.StartsWith($personal + '\', [StringComparison]::OrdinalIgnoreCase)) { return $true }
    }
    return $false
}

# True when $Path is, or contains, one of the -ProtectPaths folders.
function Test-IsProtectedPath {
    param([string]$Path)
    if (-not $ProtectPaths -or -not $Path) { return $false }
    $p = $Path.TrimEnd('\')
    foreach ($keep in $ProtectPaths) {
        if ($keep -ieq $p) { return $true }
        if ($keep.StartsWith($p + '\', [StringComparison]::OrdinalIgnoreCase)) { return $true }
    }
    return $false
}

# Size of a folder (or single file) in bytes.
# Walks with .NET enumerators instead of Get-ChildItem -Recurse: several times
# faster, constant memory, long-path aware, and it never follows junctions or
# symlinks (so a link can't inflate the number or lead outside the folder).
function Get-FolderSize {
    param([string]$Path)
    if (-not $Path) { return 0 }
    if ([System.IO.File]::Exists($Path)) {
        try { return [int64](New-Object System.IO.FileInfo($Path)).Length } catch { return 0 }
    }
    if (-not [System.IO.Directory]::Exists($Path)) { return 0 }

    $root = $null
    if ($Path -match '^[A-Za-z]:\\') {
        try { $root = New-Object System.IO.DirectoryInfo('\\?\' + $Path); [void]$root.Exists } catch { $root = $null }
    }
    if (-not $root) { $root = New-Object System.IO.DirectoryInfo($Path) }

    [int64]$total = 0
    $reparse = [System.IO.FileAttributes]::ReparsePoint
    $stack = New-Object 'System.Collections.Generic.Stack[System.IO.DirectoryInfo]'
    $stack.Push($root)
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        try {
            foreach ($entry in $dir.EnumerateFileSystemInfos()) {
                if ($entry -is [System.IO.FileInfo]) { $total += $entry.Length }
                elseif (($entry.Attributes -band $reparse) -eq 0) { $stack.Push($entry) }
            }
        } catch {}   # access denied / vanished mid-walk: skip that folder
    }
    return $total
}

# True when a delete would succeed: nothing else holds the file open and we
# are allowed to modify it (some Windows logs are readable but not removable).
function Test-FileFree {
    param([string]$Path)
    try {
        $access = [System.IO.FileAccess]::ReadWrite
        if (([System.IO.File]::GetAttributes($Path) -band [System.IO.FileAttributes]::ReadOnly) -ne 0) {
            $access = [System.IO.FileAccess]::Read    # the cleaner clears read-only before deleting
        }
        $fs = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open, $access, [System.IO.FileShare]::None)
        $fs.Close()
        return $true
    } catch { return $false }
}

# Bytes under a path that a cleanup could really remove: like Get-FolderSize,
# but files that are in use (or unreadable) are left out. Used by the dry run
# so the scan total matches what a clean frees.
function Get-DeletableSize {
    param([string]$Path)
    if (-not $Path) { return 0 }
    if ([System.IO.File]::Exists($Path)) {
        try {
            $len = [int64](New-Object System.IO.FileInfo($Path)).Length
            if ($len -gt 0 -and (Test-FileFree $Path)) { return $len }
        } catch {}
        return 0
    }
    if (-not [System.IO.Directory]::Exists($Path)) { return 0 }

    $root = $null
    if ($Path -match '^[A-Za-z]:\\') {
        try { $root = New-Object System.IO.DirectoryInfo('\\?\' + $Path); [void]$root.Exists } catch { $root = $null }
    }
    if (-not $root) { $root = New-Object System.IO.DirectoryInfo($Path) }

    [int64]$total = 0
    $reparse = [System.IO.FileAttributes]::ReparsePoint
    $stack = New-Object 'System.Collections.Generic.Stack[System.IO.DirectoryInfo]'
    $stack.Push($root)
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        try {
            foreach ($entry in $dir.EnumerateFileSystemInfos()) {
                if ($entry -is [System.IO.FileInfo]) {
                    if ($entry.Length -gt 0 -and (Test-FileFree $entry.FullName)) { $total += $entry.Length }
                }
                elseif (($entry.Attributes -band $reparse) -eq 0) { $stack.Push($entry) }
            }
        } catch {}
    }
    return $total
}

# Delete a file or a whole folder tree as fast as Windows allows.
# Returns $true when the path is gone afterwards.
function Remove-PathFast {
    param([string]$Path)
    try {
        $attr = [System.IO.File]::GetAttributes($Path)
        if (($attr -band [System.IO.FileAttributes]::Directory) -eq 0) {
            if (($attr -band [System.IO.FileAttributes]::ReadOnly) -ne 0) {
                [System.IO.File]::SetAttributes($Path, [System.IO.FileAttributes]::Normal)
            }
            [System.IO.File]::Delete($Path)
            return $true
        }
        if (($attr -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
            [System.IO.Directory]::Delete($Path, $false)    # junction/symlink: remove the link, never its target
            return $true
        }
        [System.IO.Directory]::Delete($Path, $true)         # one native recursive delete
        return $true
    } catch {}

    # Slow path: something inside is locked or read-only - remove what we can.
    try {
        Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop
        return $true
    } catch { return $false }
}

# Remove everything inside a folder but keep the folder itself.
# Locked / in-use files are skipped without throwing.
function Remove-FolderContents {
    param(
        [Parameter(Mandatory)] [string]$Path,
        [Parameter(Mandatory)] [string]$Section,
        [string[]]$ExcludeNames = @()
    )
    if (-not (Test-Path -LiteralPath $Path)) {
        Write-Log "Skip (not found): $Path" -Level DEBUG
        return
    }
    if (Test-IsCriticalPath $Path) {
        Write-Log "REFUSED critical path: $Path" -Level WARN
        return
    }

    # Skip duplicates - happens when env vars resolve to the same folder.
    try { $canonical = (Resolve-Path -LiteralPath $Path -ErrorAction Stop).Path.TrimEnd('\') }
    catch { $canonical = $Path.TrimEnd('\') }
    if (-not $Script:ProcessedPaths.Add($canonical)) {
        Write-Log "Already processed: $canonical" -Level DEBUG
        return
    }

    $sizeBefore = Get-FolderSize -Path $Path
    $fileCount  = 0
    $errCount   = 0
    $kept       = 0
    [int64]$dryBytes = 0

    Write-Log "Cleaning: $Path  ($(Format-Size $sizeBefore))" -Level INFO

    try {
        $items = Get-ChildItem -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    } catch { $items = @() }

    foreach ($item in $items) {
        if ($ExcludeNames -contains $item.Name) {
            Write-Log "  Excluded: $($item.FullName)" -Level DEBUG
            $kept++
            continue
        }
        if (Test-IsCriticalPath $item.FullName) {
            Write-Log "  Skipped critical: $($item.FullName)" -Level DEBUG
            $kept++
            continue
        }
        if (Test-IsProtectedPath $item.FullName) {
            Write-Log "  Protected: $($item.FullName)" -Level DEBUG
            $kept++
            continue
        }
        if ($DryRun) {
            # Count only what a clean could remove: files in use stay behind.
            $can = Get-DeletableSize -Path $item.FullName
            $dryBytes += $can
            if ($can -gt 0 -or $item.PSIsContainer -or $item.Length -eq 0) {
                Write-Log "  [DRY] Would delete: $($item.FullName)" -Level DEBUG
                $fileCount++
            } else {
                Write-Log "  [DRY] In use, would skip: $($item.FullName)" -Level DEBUG
            }
            continue
        }
        if (Remove-PathFast $item.FullName) {
            $fileCount++
            Write-Log "  Deleted: $($item.FullName)" -Level DEBUG
        } else {
            $errCount++
            Write-Log "  Locked/skip: $($item.FullName)" -Level DEBUG
        }
    }

    # Everything went: no need to walk the folder a second time.
    $sizeAfter = if ($DryRun -or ($errCount -eq 0 -and $kept -eq 0)) { 0 } else { Get-FolderSize -Path $Path }
    $freed     = [Math]::Max([int64]0, [int64]($sizeBefore - $sizeAfter))
    if ($DryRun) { $freed = $dryBytes }

    Add-Stat -Section $Section -Bytes $freed -Items $fileCount -Errors $errCount
}

# Remove a single folder entirely (folder itself plus contents).
function Remove-Folder {
    param(
        [Parameter(Mandatory)] [string]$Path,
        [Parameter(Mandatory)] [string]$Section
    )
    if (-not (Test-Path -LiteralPath $Path)) { return }
    if (Test-IsCriticalPath $Path) {
        Write-Log "REFUSED critical path: $Path" -Level WARN
        return
    }

    $size = Get-FolderSize -Path $Path
    Write-Log "Removing folder: $Path  ($(Format-Size $size))" -Level INFO

    if ($DryRun) {
        Add-Stat -Section $Section -Bytes $size -Items 1 -Errors 0
        return
    }
    if (Remove-PathFast $Path) {
        Add-Stat -Section $Section -Bytes $size -Items 1 -Errors 0
    } else {
        # Partly removed (something inside is in use): count what actually went.
        $left = Get-FolderSize -Path $Path
        Write-Log "Partly removed (files in use): $Path" -Level WARN
        Add-Stat -Section $Section -Bytes ([Math]::Max([int64]0, [int64]($size - $left))) -Items 0 -Errors 1
    }
}

function Add-Stat {
    param(
        [Parameter(Mandatory)] [string]$Section,
        [int64]$Bytes  = 0,
        [int]  $Items  = 0,
        [int]  $Errors = 0
    )
    if (-not $Script:Report.Contains($Section)) {
        $Script:Report[$Section] = [pscustomobject]@{
            Section = $Section
            Bytes   = [int64]0
            Items   = 0
            Errors  = 0
        }
    }
    $row = $Script:Report[$Section]
    $row.Bytes  += $Bytes
    $row.Items  += $Items
    $row.Errors += $Errors
    Send-AppEvent @{ t = 'stat'; phase = $Script:CurrentPhase; section = $Section
                     bytes = $row.Bytes; items = $row.Items; errors = $row.Errors }
}

# ---------------------------------------------------------------------------
# 4.  WINDOWS TEMP & SYSTEM CACHES
# ---------------------------------------------------------------------------
function Invoke-WindowsTempCleanup {
    Write-Section "Windows Temp & System Caches"

    $section = 'Windows Temp'
    Remove-FolderContents -Path "$env:WINDIR\Temp"           -Section $section
    Remove-FolderContents -Path $env:TEMP                    -Section $section
    Remove-FolderContents -Path "$env:LOCALAPPDATA\Temp"     -Section $section

    # Per-user temp folders (other accounts, on every fixed drive)
    foreach ($profileDir in (Get-AllUserProfileDirs)) {
        $userTemp = Join-Path $profileDir 'AppData\Local\Temp'
        if (Test-Path $userTemp) { Remove-FolderContents -Path $userTemp -Section $section }
    }

    # Prefetch - safe to clear, Windows rebuilds it
    Remove-FolderContents -Path "$env:WINDIR\Prefetch"       -Section 'Prefetch'

    # Thumbnail cache
    Remove-FolderContents -Path "$env:LOCALAPPDATA\Microsoft\Windows\Explorer" -Section 'Thumbnail Cache' -ExcludeNames @('iconcache.db')

    # DirectX shader cache
    Remove-FolderContents -Path "$env:LOCALAPPDATA\D3DSCache" -Section 'DirectX Shader Cache'
    Remove-FolderContents -Path "$env:LOCALAPPDATA\NVIDIA\DXCache" -Section 'DirectX Shader Cache'
    Remove-FolderContents -Path "$env:LOCALAPPDATA\NVIDIA\GLCache" -Section 'DirectX Shader Cache'

    # Delivery Optimization download cache
    Remove-FolderContents -Path "$env:WINDIR\SoftwareDistribution\DeliveryOptimization" -Section 'Delivery Optimization'

    # Windows Error Reporting
    Remove-FolderContents -Path "$env:ProgramData\Microsoft\Windows\WER\ReportArchive" -Section 'Windows Error Reporting'
    Remove-FolderContents -Path "$env:ProgramData\Microsoft\Windows\WER\ReportQueue"   -Section 'Windows Error Reporting'
    Remove-FolderContents -Path "$env:LOCALAPPDATA\Microsoft\Windows\WER"              -Section 'Windows Error Reporting'

    # Windows log files (CBS / Panther / WindowsUpdate.log etc.)
    Remove-FolderContents -Path "$env:WINDIR\Logs"           -Section 'Windows Logs'
    Remove-FolderContents -Path "$env:WINDIR\Panther"        -Section 'Windows Logs'
    Get-ChildItem "$env:WINDIR" -Filter '*.log' -Force -ErrorAction SilentlyContinue |
        ForEach-Object {
            if ($DryRun) {
                if (Test-FileFree $_.FullName) { Add-Stat -Section 'Windows Logs' -Bytes $_.Length -Items 1 }
            } else {
                try {
                    $sz = $_.Length
                    Remove-Item $_.FullName -Force -ErrorAction Stop
                    Add-Stat -Section 'Windows Logs' -Bytes $sz -Items 1
                } catch { Add-Stat -Section 'Windows Logs' -Errors 1 }
            }
        }
}

# ---------------------------------------------------------------------------
# 5.  WINDOWS UPDATE CACHE  (requires service stop/start)
# ---------------------------------------------------------------------------
function Invoke-WindowsUpdateCacheCleanup {
    Write-Section "Windows Update Download Cache"

    $services = @('wuauserv','bits','msiserver')
    $previous = @{}

    $prefix = if ($DryRun) { '[DRY] Would stop service: ' } else { 'Stopping service: ' }
    foreach ($svc in $services) {
        try {
            $s = Get-Service -Name $svc -ErrorAction Stop
            $previous[$svc] = $s.Status
            if ($s.Status -eq 'Running') {
                Write-Log "${prefix}$svc" -Level INFO
                if (-not $DryRun) { Stop-Service -Name $svc -Force -ErrorAction SilentlyContinue }
            }
        } catch { Write-Log "Service not found: $svc" -Level DEBUG }
    }

    Remove-FolderContents -Path "$env:WINDIR\SoftwareDistribution\Download"      -Section 'Windows Update Cache'
    # catroot2 (the signature catalog database) and DataStore\Logs (the update
    # database's fixed-size journal) are deliberately left alone: Windows
    # recreates both within seconds, so deleting them frees nothing.

    $rprefix = if ($DryRun) { '[DRY] Would restart service: ' } else { 'Restarting service: ' }
    foreach ($svc in $services) {
        if ($previous.ContainsKey($svc) -and $previous[$svc] -eq 'Running') {
            Write-Log "${rprefix}$svc" -Level INFO
            if (-not $DryRun) {
                try { Start-Service -Name $svc -ErrorAction Stop }
                catch { Write-Log "Could not restart $svc - $($_.Exception.Message)" -Level WARN }
            }
        }
    }
}

# ---------------------------------------------------------------------------
# 6.  RECYCLE BIN
# ---------------------------------------------------------------------------
function Invoke-RecycleBinCleanup {
    Write-Section "Recycle Bin"
    $section = 'Recycle Bin'

    # Estimate size first
    $size = 0
    foreach ($root in $Script:FixedDrives) {
        $rb = Join-Path $root '$Recycle.Bin'
        if (Test-Path -LiteralPath $rb) { $size += Get-FolderSize -Path $rb }
    }
    Write-Log "Recycle Bin size: $(Format-Size $size)" -Level INFO

    if ($DryRun) {
        Add-Stat -Section $section -Bytes $size -Items 1
        return
    }
    try {
        Clear-RecycleBin -Force -ErrorAction Stop
        Add-Stat -Section $section -Bytes $size -Items 1
    } catch {
        Write-Log "Clear-RecycleBin failed: $($_.Exception.Message)" -Level WARN
        Add-Stat -Section $section -Errors 1
    }
}

# ---------------------------------------------------------------------------
# 7.  BROWSER CACHE
# ---------------------------------------------------------------------------
# Only cache/temp data is removed. Bookmarks, passwords, history, cookies,
# extensions and login sessions are preserved.
function Invoke-BrowserCacheCleanup {
    Write-Section "Browser Caches (Chrome / Edge / Firefox)"

    $userBases = Get-AllUserProfileDirs

    foreach ($u in $userBases) {

        # ---- Chrome --------------------------------------------------------
        $chromeRoot = Join-Path $u 'AppData\Local\Google\Chrome\User Data'
        if (Test-Path $chromeRoot) {
            Get-ChildItem $chromeRoot -Directory -Force -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -eq 'Default' -or $_.Name -like 'Profile*' } |
                ForEach-Object {
                    foreach ($cache in @('Cache','Code Cache','GPUCache','Service Worker\CacheStorage','Service Worker\ScriptCache')) {
                        Remove-FolderContents -Path (Join-Path $_.FullName $cache) -Section 'Chrome Cache'
                    }
                }
        }

        # ---- Edge ----------------------------------------------------------
        $edgeRoot = Join-Path $u 'AppData\Local\Microsoft\Edge\User Data'
        if (Test-Path $edgeRoot) {
            Get-ChildItem $edgeRoot -Directory -Force -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -eq 'Default' -or $_.Name -like 'Profile*' } |
                ForEach-Object {
                    foreach ($cache in @('Cache','Code Cache','GPUCache','Service Worker\CacheStorage','Service Worker\ScriptCache')) {
                        Remove-FolderContents -Path (Join-Path $_.FullName $cache) -Section 'Edge Cache'
                    }
                }
        }

        # ---- Firefox -------------------------------------------------------
        $ffRoot = Join-Path $u 'AppData\Local\Mozilla\Firefox\Profiles'
        if (Test-Path $ffRoot) {
            Get-ChildItem $ffRoot -Directory -Force -ErrorAction SilentlyContinue |
                ForEach-Object {
                    foreach ($cache in @('cache2','startupCache','OfflineCache','thumbnails','shader-cache')) {
                        Remove-FolderContents -Path (Join-Path $_.FullName $cache) -Section 'Firefox Cache'
                    }
                }
        }
        $ffRoaming = Join-Path $u 'AppData\Roaming\Mozilla\Firefox\Profiles'
        if (Test-Path $ffRoaming) {
            Get-ChildItem $ffRoaming -Directory -Force -ErrorAction SilentlyContinue |
                ForEach-Object {
                    foreach ($cache in @('cache2','startupCache')) {
                        Remove-FolderContents -Path (Join-Path $_.FullName $cache) -Section 'Firefox Cache'
                    }
                }
        }
    }
}

# ---------------------------------------------------------------------------
# 8.  DEVELOPER PACKAGE-MANAGER CACHES
# ---------------------------------------------------------------------------
function Invoke-DevToolCacheCleanup {
    Write-Section "Developer Tool Caches"

    $prefix = if ($DryRun) { '[DRY] Would run: ' } else { 'Running: ' }

    # npm
    if (Get-Command npm -ErrorAction SilentlyContinue) {
        Write-Log "${prefix}npm cache clean --force" -Level INFO
        if (-not $DryRun) {
            try { npm cache clean --force 2>&1 | Out-Null } catch { Write-Log "npm cache clean failed" -Level WARN }
        }
    }
    Remove-FolderContents -Path "$env:APPDATA\npm-cache"        -Section 'npm Cache'
    Remove-FolderContents -Path "$env:LOCALAPPDATA\npm-cache"   -Section 'npm Cache'

    # yarn
    if (Get-Command yarn -ErrorAction SilentlyContinue) {
        Write-Log "${prefix}yarn cache clean" -Level INFO
        if (-not $DryRun) {
            try { yarn cache clean 2>&1 | Out-Null } catch { Write-Log "yarn cache clean failed" -Level WARN }
        }
    }
    Remove-FolderContents -Path "$env:LOCALAPPDATA\Yarn\Cache" -Section 'Yarn Cache'

    # pnpm
    if (Get-Command pnpm -ErrorAction SilentlyContinue) {
        Write-Log "${prefix}pnpm store prune" -Level INFO
        if (-not $DryRun) {
            try { pnpm store prune 2>&1 | Out-Null } catch { Write-Log "pnpm store prune failed" -Level WARN }
        }
    }
    Remove-FolderContents -Path "$env:LOCALAPPDATA\pnpm-cache" -Section 'pnpm Cache'
    Remove-FolderContents -Path "$env:LOCALAPPDATA\pnpm\store" -Section 'pnpm Cache'

    # node-gyp
    Remove-FolderContents -Path "$env:LOCALAPPDATA\node-gyp\Cache" -Section 'node-gyp Cache'

    # Other common dev caches
    Remove-FolderContents -Path "$env:LOCALAPPDATA\Microsoft\TypeScript" -Section 'TypeScript Cache'
    Remove-FolderContents -Path "$env:LOCALAPPDATA\esbuild\Cache"        -Section 'esbuild Cache'
    Remove-FolderContents -Path "$env:LOCALAPPDATA\NuGet\v3-cache"       -Section 'NuGet Cache'
    Remove-FolderContents -Path "$env:USERPROFILE\.nuget\packages"       -Section 'NuGet Cache'

    # Pip / Python
    Remove-FolderContents -Path "$env:LOCALAPPDATA\pip\Cache"            -Section 'pip Cache'

    # Gradle / Maven (kept conservative - only caches subfolder)
    Remove-FolderContents -Path "$env:USERPROFILE\.gradle\caches"        -Section 'Gradle Cache'
}

# ---------------------------------------------------------------------------
# 8a. AI TOOL CACHES  (Claude / Cursor / DeepSeek / OpenCode / VS Code ...)
# ---------------------------------------------------------------------------
# Only regenerable data is removed by default: Chromium/Electron caches,
# crash dumps, logs, downloaded updaters and superseded app versions.
# Sign-ins, settings, chats and agent state are preserved. Chat/session
# history is only removed with -IncludeAIHistory.

# Electron/Chromium cache subfolders - safe to delete, rebuilt on launch.
$Script:ElectronCacheDirs = @(
    'Cache', 'Code Cache', 'GPUCache', 'GPUPersistentCache', 'GrShaderCache',
    'ShaderCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache',
    'Crashpad', 'logs', 'sentry',
    'Service Worker\CacheStorage', 'Service Worker\ScriptCache',
    'CachedExtensionVSIXs', 'CachedProfilesData'
)

# Electron app data roots (relative to the user profile) -> report section.
$Script:AIAppDataRoots = [ordered]@{
    'AppData\Roaming\Claude'                    = 'Claude Desktop Cache'
    'AppData\Roaming\@deepseek-ai\dsh-desktop'  = 'DeepSeek Cache'
    'AppData\Roaming\Cursor'                    = 'Cursor Cache'
    'AppData\Roaming\Code'                      = 'VS Code Cache'
    'AppData\Roaming\Code - Insiders'           = 'VS Code Cache'
    'AppData\Roaming\Windsurf'                  = 'Windsurf Cache'
    'AppData\Roaming\Antigravity'               = 'Antigravity Cache'
    'AppData\Roaming\Trae'                      = 'Trae Cache'
    'AppData\Roaming\Kiro'                      = 'Kiro Cache'
}

# Downloaded installers / updater staging folders (contents only).
$Script:AIUpdaterDirs = [ordered]@{
    'AppData\Local\@deepseek-aidsh-desktop-updater' = 'DeepSeek Updater'
    'AppData\Local\cursor-updater'                  = 'Cursor Updater'
    'AppData\Local\cursor-compile-cache'            = 'Cursor Cache'
    'AppData\Local\claude-updater'                  = 'Claude Desktop Cache'
    'AppData\Local\windsurf-updater'                = 'Windsurf Cache'
}

# Delete all but the newest $Keep entries in a folder. With -VersionNamesOnly
# only entries named like a version (e.g. 2.1.309) are considered and are
# ordered by version; otherwise entries are ordered by last write time.
function Remove-OldEntries {
    param(
        [Parameter(Mandatory)] [string]$Path,
        [Parameter(Mandatory)] [string]$Section,
        [int]$Keep = 1,
        [switch]$VersionNamesOnly
    )
    if (-not (Test-Path -LiteralPath $Path)) { return }

    $entries = @(Get-ChildItem -LiteralPath $Path -Force -ErrorAction SilentlyContinue)
    if ($VersionNamesOnly) {
        $entries = @($entries | Where-Object { $v = $null; [version]::TryParse($_.Name, [ref]$v) } |
                     Sort-Object { [version]$_.Name } -Descending)
    } else {
        $entries = @($entries | Sort-Object LastWriteTime -Descending)
    }

    foreach ($old in ($entries | Select-Object -Skip $Keep)) {
        Remove-Folder -Path $old.FullName -Section $Section
    }
}

function Invoke-AIToolCacheCleanup {
    if ($NoAICache) { return }

    Write-Section "AI Tool Caches (Claude / Cursor / DeepSeek / OpenCode / VS Code)"

    # Running apps keep some cache files locked; those are skipped safely.
    $running = Get-Process -ErrorAction SilentlyContinue |
               Where-Object { $_.ProcessName -in @('Claude','Cursor','Code','DeepSeek Harness','opencode','Windsurf','Antigravity') } |
               Select-Object -ExpandProperty ProcessName -Unique
    if ($running) {
        Write-Log "Running AI apps: $($running -join ', '). Close them for a fuller cleanup (locked files are skipped)." -Level WARN
    }

    foreach ($u in (Get-AllUserProfileDirs)) {

        # ---- Electron caches for each AI app / editor ----------------------
        $appRoots = @()
        foreach ($rel in $Script:AIAppDataRoots.Keys) {
            $appRoots += [pscustomobject]@{ Path = (Join-Path $u $rel); Section = $Script:AIAppDataRoots[$rel] }
        }
        # Claude Desktop (MSIX build) keeps its data in Claude-Data\claude_<id>
        $claudeData = Join-Path $u 'AppData\Local\Claude-Data'
        if (Test-Path $claudeData) {
            Get-ChildItem $claudeData -Directory -Force -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -like 'claude_*' } |
                ForEach-Object { $appRoots += [pscustomobject]@{ Path = $_.FullName; Section = 'Claude Desktop Cache' } }
        }

        foreach ($app in $appRoots) {
            if (-not (Test-Path $app.Path)) { continue }
            foreach ($cache in $Script:ElectronCacheDirs) {
                Remove-FolderContents -Path (Join-Path $app.Path $cache) -Section $app.Section
            }
            # VS Code-based editors keep one compiled-code cache per build;
            # only the newest build's cache is still used.
            Remove-OldEntries -Path (Join-Path $app.Path 'CachedData') -Section $app.Section -Keep 1
            # Bundled Claude Code versions inside Claude Desktop
            Remove-OldEntries -Path (Join-Path $app.Path 'claude-code') -Section 'Claude Code Old Versions' -Keep 1 -VersionNamesOnly
        }

        Remove-FolderContents -Path (Join-Path $u 'AppData\Local\Claude\logs') -Section 'Claude Desktop Cache'

        # ---- Downloaded updaters / installers ------------------------------
        foreach ($rel in $Script:AIUpdaterDirs.Keys) {
            Remove-FolderContents -Path (Join-Path $u $rel) -Section $Script:AIUpdaterDirs[$rel]
        }

        # ---- Claude Code CLI -----------------------------------------------
        Remove-FolderContents -Path (Join-Path $u '.claude\cache')                         -Section 'Claude Code Cache'
        Remove-FolderContents -Path (Join-Path $u '.claude\downloads')                     -Section 'Claude Code Cache'
        Remove-FolderContents -Path (Join-Path $u 'AppData\Local\claude-cli-nodejs\Cache') -Section 'Claude Code Cache'
        Remove-OldEntries     -Path (Join-Path $u '.local\share\claude\versions') -Section 'Claude Code Old Versions' -Keep 1 -VersionNamesOnly

        # ---- OpenCode ------------------------------------------------------
        Remove-FolderContents -Path (Join-Path $u '.cache\opencode')                   -Section 'OpenCode Cache'
        Remove-FolderContents -Path (Join-Path $u '.local\share\opencode\log')         -Section 'OpenCode Cache'
        Remove-FolderContents -Path (Join-Path $u '.local\share\opencode\tool-output') -Section 'OpenCode Cache'

        # ---- Cursor CLI / agent logs ---------------------------------------
        Remove-FolderContents -Path (Join-Path $u '.cursor\browser-logs') -Section 'Cursor Cache'
    }

    if ($IncludeAIHistory) { Invoke-AIHistoryCleanup }
}

# Opt-in: chat / session history. Frees the most space but is irreversible.
function Invoke-AIHistoryCleanup {
    $targets = @()
    foreach ($u in (Get-AllUserProfileDirs)) {
        $oc = Join-Path $u '.local\share\opencode'
        foreach ($name in @('opencode.db','opencode.db-wal','opencode.db-shm','snapshot')) {
            $targets += [pscustomobject]@{ Path = (Join-Path $oc $name); Section = 'OpenCode History'; Keep = @() }
        }
        # Claude Code transcripts per project - the 'memory' folder is kept.
        $projects = Join-Path $u '.claude\projects'
        if (Test-Path $projects) {
            Get-ChildItem $projects -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
                $targets += [pscustomobject]@{ Path = $_.FullName; Section = 'Claude Code History'; Keep = @('memory') }
            }
        }
        $targets += [pscustomobject]@{ Path = (Join-Path $u '.claude\file-history'); Section = 'Claude Code History'; Keep = @() }
    }
    $targets = @($targets | Where-Object { Test-Path -LiteralPath $_.Path })
    if (-not $targets) { return }

    $total = ($targets | ForEach-Object { Get-FolderSize -Path $_.Path } | Measure-Object -Sum).Sum
    Write-Log "AI chat/session history found: $(Format-Size $total)" -Level INFO

    if (-not $SkipConfirmation -and -not $DryRun) {
        Write-Host ""
        Write-Host "  AI chat/session history (OpenCode sessions, Claude Code transcripts)" -ForegroundColor Yellow
        Write-Host "  uses $(Format-Size $total). Deleting it CANNOT be undone." -ForegroundColor Yellow
        $ans = Read-Host "  Delete AI chat/session history? (y/N)"
        if ($ans -notmatch '^[Yy]') {
            Write-Log "User declined AI history removal." -Level INFO
            return
        }
    }

    foreach ($t in $targets) {
        if ($t.Keep.Count -gt 0) {
            Remove-FolderContents -Path $t.Path -Section $t.Section -ExcludeNames $t.Keep
        } else {
            # Works for single files (opencode.db) as well as folders.
            Remove-Folder -Path $t.Path -Section $t.Section
        }
    }
}

# ---------------------------------------------------------------------------
# 8b. PROJECT-SCAN HELPERS  (fast, skip-aware indexer)
# ---------------------------------------------------------------------------
# Directory names we never descend into while indexing. Keeps scans out of
# VCS metadata, system folders, and other huge trees that cannot contain
# dev build artifacts we care about.
$Script:IndexSkipDirNames = @(
    '.git', '.svn', '.hg', '.bzr',
    '$Recycle.Bin', 'System Volume Information', 'Recovery', 'Config.Msi',
    'Windows', 'Program Files', 'Program Files (x86)', 'WinSxS',
    'Boot', 'EFI', 'PerfLogs', 'MSOCache',
    'vendor', '.pnpm', '.yarn'
)

# Build-artifact folder names the scan collects (and does NOT recurse into).
$Script:ArtifactDirNames = @(
    '.next', 'dist', 'build', '.cache', '.turbo', '.parcel-cache',
    '.vite', '.nuxt', '.svelte-kit', '.angular', 'out', '.output', 'node_modules'
)

# System / protected top-level folder names on any drive root.
$Script:DriveRootSkipNames = @(
    '$Recycle.Bin', 'System Volume Information', 'Recovery', 'Config.Msi',
    'Windows', 'Program Files', 'Program Files (x86)', 'PerfLogs', 'MSOCache',
    '.pnpm-store'
)

# Default scan roots per user profile and per secondary drive.
$Script:DevSubFolders = @(
    'Desktop', 'Documents', 'Downloads', 'source', 'Projects', 'Dev',
    'Code', 'Repos', 'Workspace', 'Office', 'Personal', 'Work',
    'Development', 'src', 'github', 'GitHub'
)

function Get-DefaultScanPaths {
    $paths = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

    # Every real profile, wherever it lives.
    foreach ($prof in (Get-AllUserProfileDirs)) {
        foreach ($sub in $Script:DevSubFolders) {
            $p = Join-Path $prof $sub
            if ([System.IO.Directory]::Exists($p)) { [void]$paths.Add($p) }
        }
    }
    # The current user's Desktop, even when redirected (OneDrive, another drive).
    try {
        $desk = [Environment]::GetFolderPath('DesktopDirectory')
        if ($desk -and [System.IO.Directory]::Exists($desk)) { [void]$paths.Add($desk) }
    } catch {}

    foreach ($driveRoot in $Script:FixedDrives) {
        # User profiles on this drive (C:\Users\..., D:\Users\..., etc.)
        $usersPath = Join-Path $driveRoot 'Users'
        if (Test-Path $usersPath) {
            Get-ChildItem $usersPath -Directory -Force -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -notin @('Public','Default','Default User','All Users') } |
                ForEach-Object {
                    foreach ($sub in $Script:DevSubFolders) {
                        $p = Join-Path $_.FullName $sub
                        if (Test-Path $p) { [void]$paths.Add($p) }
                    }
                }
        }

        if ($driveRoot -ieq $Script:SystemDrive) { continue }

        # Secondary drives: add known dev roots and each top-level folder
        # (e.g. D:\Office, D:\Projects) — never the bare drive root D:\ itself.
        foreach ($sub in $Script:DevSubFolders) {
            $p = Join-Path $driveRoot $sub
            if (Test-Path $p) { [void]$paths.Add($p) }
        }
        Get-ChildItem $driveRoot -Directory -Force -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -notin $Script:DriveRootSkipNames } |
            ForEach-Object { [void]$paths.Add($_.FullName) }
    }

    return @($paths | Sort-Object)
}

# Stack-based directory walker. Finds artifact folders without descending
# into them (so a node_modules tree with millions of files is never walked).
function Find-DevArtifactFolders {
    param(
        [Parameter(Mandatory)] [string]$Root,
        [switch]$CollectNodeModules
    )

    $results    = New-Object System.Collections.Generic.List[System.IO.DirectoryInfo]
    $stack      = New-Object System.Collections.Generic.Stack[string]
    $visited    = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    $skipSet    = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    $targetSet  = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($n in $Script:IndexSkipDirNames) { [void]$skipSet.Add($n) }
    foreach ($n in $Script:ArtifactDirNames)   { [void]$targetSet.Add($n) }

    $stack.Push($Root)
    $dirsScanned  = 0
    $lastProgress = Get-Date

    while ($stack.Count -gt 0) {
        $current = $stack.Pop()
        if (-not $visited.Add($current)) { continue }

        $dirsScanned++
        $now = Get-Date
        if (($now - $lastProgress).TotalSeconds -ge 2) {
            Write-Progress -Activity "Indexing project folders" -Status "$Root - $dirsScanned dirs scanned" -CurrentOperation $current -PercentComplete -1
            Write-Log "  ... $dirsScanned dirs scanned under $Root" -Level INFO
            $lastProgress = $now
        }

        $children = @()
        try {
            $children = @((New-Object System.IO.DirectoryInfo($current)).EnumerateDirectories())
        } catch {
            Write-Log "  Access denied, skipping: $current" -Level DEBUG
            continue
        }

        foreach ($child in $children) {
            $name = $child.Name
            if ($skipSet.Contains($name)) { continue }
            # Never walk through junctions / symlinks: they can loop or point anywhere.
            if (($child.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) { continue }

            if ($targetSet.Contains($name)) {
                if ($name -eq 'node_modules' -and -not $CollectNodeModules) { continue }
                [void]$results.Add($child)
                continue   # found a target — do NOT recurse into it
            }

            if (Test-IsCriticalPath $child.FullName) { continue }
            $stack.Push($child.FullName)
        }
    }

    Write-Progress -Activity "Indexing project folders" -Completed
    return $results
}

# ---------------------------------------------------------------------------
# 9.  RECURSIVE PROJECT-FOLDER SCAN
# ---------------------------------------------------------------------------
# Walks dev/project folders on every fixed drive looking for build / cache
# directories, then deletes them. Uses a skip-aware indexer so large trees
# like node_modules are never walked into.
function Invoke-ProjectFolderScan {
    Write-Section "Project Folder Scan (build / cache artifacts)"

    if (-not $ScanPaths -or $ScanPaths.Count -eq 0) {
        $ScanPaths = Get-DefaultScanPaths
    }
    $ScanPaths = $ScanPaths | Where-Object { Test-Path $_ } | Sort-Object -Unique
    if (-not $ScanPaths) {
        Write-Log "No project folders detected. Skipping scan." -Level WARN
        return
    }

    Write-Log "Scanning $($ScanPaths.Count) location(s):" -Level INFO
    foreach ($p in $ScanPaths) { Write-Log "  -> $p" -Level INFO }

    # Step 1 - index candidates with the fast skip-aware walker.
    $candidates = New-Object System.Collections.Generic.List[System.IO.DirectoryInfo]
    foreach ($root in $ScanPaths) {
        Write-Log "Indexing: $root" -Level INFO
        try {
            $found = Find-DevArtifactFolders -Root $root -CollectNodeModules:$IncludeNodeModules
            foreach ($f in $found) { [void]$candidates.Add($f) }
            Write-Log "  Found $($found.Count) candidate(s) under $root" -Level INFO
        } catch {
            Write-Log "Index error on $root - $($_.Exception.Message)" -Level WARN
        }
    }
    Write-Log "Total candidates: $($candidates.Count)" -Level INFO

    # Step 2 - confirm node_modules removal once for the whole batch.
    $removeNodeModules = $IncludeNodeModules
    $nmCount = ($candidates | Where-Object { $_.Name -eq 'node_modules' }).Count
    if ($nmCount -gt 0 -and $removeNodeModules -and -not $SkipConfirmation) {
        $totalNm = ($candidates | Where-Object { $_.Name -eq 'node_modules' } |
                    ForEach-Object { Get-FolderSize -Path $_.FullName } | Measure-Object -Sum).Sum
        Write-Host ""
        Write-Host "  Found $nmCount node_modules folders ($(Format-Size $totalNm))." -ForegroundColor Yellow
        $ans = Read-Host "  Delete all node_modules folders? (y/N)"
        if ($ans -notmatch '^[Yy]') {
            Write-Log "User declined node_modules removal." -Level INFO
            $removeNodeModules = $false
        }
    } elseif (-not $IncludeNodeModules) {
        $removeNodeModules = $false
    }

    # Step 3 - delete with progress bar.
    $i = 0
    foreach ($c in $candidates) {
        $i++
        Write-Progress -Activity "Cleaning project folders" -Status $c.FullName -PercentComplete (($i / [Math]::Max(1,$candidates.Count)) * 100)

        if ($c.Name -eq 'node_modules' -and -not $removeNodeModules) { continue }
        if (Test-IsCriticalPath $c.FullName) { continue }

        $section = if ($c.Name -eq 'node_modules') { 'node_modules' } else { "Project: $($c.Name)" }
        Remove-Folder -Path $c.FullName -Section $section
    }
    Write-Progress -Activity "Cleaning project folders" -Completed
}

# ---------------------------------------------------------------------------
# 10. DOCKER CLEANUP
# ---------------------------------------------------------------------------
function Invoke-DockerCleanup {
    if ($NoDocker) { return }

    $docker = Get-Command docker -ErrorAction SilentlyContinue
    if (-not $docker) {
        Write-Log "Docker not installed - skipping." -Level DEBUG
        return
    }

    Write-Section "Docker Cleanup"

    # Verify the daemon is reachable
    try {
        $null = docker info 2>$null
        if ($LASTEXITCODE -ne 0) { throw "Docker daemon unavailable" }
    } catch {
        Write-Log "Docker daemon not running - skipping." -Level WARN
        return
    }

    if ($DryRun) {
        Write-Log "[DRY] Would run: docker system prune -a -f"  -Level INFO
        Write-Log "[DRY] Would run: docker volume prune -f"     -Level INFO
        return
    }

    try {
        Write-Log "Running: docker system prune -a -f" -Level INFO
        $out = docker system prune -a -f 2>&1 | Out-String
        Write-Log $out.Trim() -Level DEBUG

        Write-Log "Running: docker volume prune -f"  -Level INFO
        $out2 = docker volume prune -f 2>&1 | Out-String
        Write-Log $out2.Trim() -Level DEBUG

        # Try to extract the reclaimed total reported by Docker
        $combined = "$out`n$out2"
        $match = [regex]::Match($combined,'Total reclaimed space:\s*([\d\.]+)\s*(B|kB|KB|MB|GB|TB)')
        if ($match.Success) {
            $val   = [double]$match.Groups[1].Value
            $unit  = $match.Groups[2].Value.ToUpper()
            $bytes = switch ($unit) {
                'B'  { $val }
                'KB' { $val * 1KB }
                'MB' { $val * 1MB }
                'GB' { $val * 1GB }
                'TB' { $val * 1TB }
                default { 0 }
            }
            Add-Stat -Section 'Docker' -Bytes ([int64]$bytes) -Items 1
        } else {
            Add-Stat -Section 'Docker' -Items 1
        }
    } catch {
        Write-Log "Docker cleanup failed: $($_.Exception.Message)" -Level WARN
        Add-Stat -Section 'Docker' -Errors 1
    }
}

# ---------------------------------------------------------------------------
# 11. SUMMARY REPORT
# ---------------------------------------------------------------------------
function Write-Summary {
    param(
        [int64]$FreedTotal,
        [System.Collections.IDictionary]$SnapBefore,
        [System.Collections.IDictionary]$SnapAfter
    )

    Write-Host ""
    Write-Host ('=' * 63) -ForegroundColor DarkCyan
    Write-Host "  CLEANUP SUMMARY"   -ForegroundColor Cyan
    Write-Host ('=' * 63) -ForegroundColor DarkCyan
    Write-Host ""

    $rows = $Script:Report.Values | Where-Object { $_.Bytes -gt 0 -or $_.Items -gt 0 -or $_.Errors -gt 0 }

    if (-not $rows) {
        Write-Host "  Nothing was removed." -ForegroundColor Yellow
    } else {
        $fmt = "  {0,-32} {1,14} {2,8} {3,8}"
        Write-Host ($fmt -f 'Section','Reclaimed','Items','Errors') -ForegroundColor White
        Write-Host ($fmt -f ('-' * 32),('-' * 14),('-' * 8),('-' * 8)) -ForegroundColor DarkGray
        foreach ($r in ($rows | Sort-Object Bytes -Descending)) {
            $color = if ($r.Errors -gt 0) { 'Yellow' } else { 'Gray' }
            Write-Host ($fmt -f $r.Section, (Format-Size $r.Bytes), $r.Items, $r.Errors) -ForegroundColor $color
        }
        Write-Host ($fmt -f ('-' * 32),('-' * 14),('-' * 8),('-' * 8)) -ForegroundColor DarkGray
        $totalItems  = ($rows | Measure-Object Items  -Sum).Sum
        $totalErrors = ($rows | Measure-Object Errors -Sum).Sum
        Write-Host ($fmt -f 'TOTAL',(Format-Size $FreedTotal),$totalItems,$totalErrors) -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "  Free space by drive:" -ForegroundColor White
    $dfmt = "    {0,-6} {1,14} {2,14} {3,14}"
    Write-Host ($dfmt -f 'Drive','Before','After','Delta') -ForegroundColor White
    Write-Host ($dfmt -f ('-'*6),('-'*14),('-'*14),('-'*14)) -ForegroundColor DarkGray

    $totBefore = [int64]0; $totAfter = [int64]0
    foreach ($root in $SnapBefore.Keys) {
        $b = [int64]$SnapBefore[$root]
        $a = [int64]$SnapAfter[$root]
        $totBefore += $b; $totAfter += $a
        $d = [int64]($a - $b)
        $dTxt  = if ($d -ge 0) { "+ $(Format-Size $d)" } else { "- $(Format-Size ([Math]::Abs([int64]$d)))" }
        $color = if ($d -gt 0) { 'Green' } elseif ($d -lt 0) { 'Yellow' } else { 'Gray' }
        Write-Host ($dfmt -f $root,(Format-Size $b),(Format-Size $a),$dTxt) -ForegroundColor $color
    }
    Write-Host ($dfmt -f ('-'*6),('-'*14),('-'*14),('-'*14)) -ForegroundColor DarkGray
    $totDelta    = [int64]($totAfter - $totBefore)
    $totDeltaTxt = if ($totDelta -ge 0) { "+ $(Format-Size $totDelta)" } else { "- $(Format-Size ([Math]::Abs([int64]$totDelta)))" }
    Write-Host ($dfmt -f 'ALL',(Format-Size $totBefore),(Format-Size $totAfter),$totDeltaTxt) -ForegroundColor Green

    $duration = (Get-Date) - $Script:StartTime
    Write-Host ""
    Write-Host "  Duration : $([int]$duration.TotalMinutes)m $($duration.Seconds)s" -ForegroundColor Gray
    Write-Host "  Log file : $LogPath"  -ForegroundColor Gray
    if ($DryRun) {
        Write-Host ""
        Write-Host "  [DRY-RUN] No files were actually deleted." -ForegroundColor Yellow
    }
    Write-Host ""
}

# ---------------------------------------------------------------------------
# 12. MAIN
# ---------------------------------------------------------------------------
function Invoke-Main {
    Write-Banner
    Write-Log "Cleanup utility started" -Level INFO -NoConsole

    if (-not $SkipConfirmation -and -not $DryRun) {
        Write-Host "  This will delete temporary files, caches, logs and developer" -ForegroundColor Yellow
        Write-Host "  build artifacts from your system. Personal documents are NOT" -ForegroundColor Yellow
        Write-Host "  affected. Run with -DryRun first to preview." -ForegroundColor Yellow
        Write-Host ""
        $ans = Read-Host "  Proceed with cleanup? (y/N)"
        if ($ans -notmatch '^[Yy]') {
            Write-Host "  Cancelled by user." -ForegroundColor Red
            return
        }
    }

    $snapBefore = Get-DriveFreeSnapshot

    $phases = @(
        @{ Key = 'system';   Run = { Invoke-WindowsTempCleanup } }
        @{ Key = 'update';   Run = { Invoke-WindowsUpdateCacheCleanup } }
        @{ Key = 'recycle';  Run = { Invoke-RecycleBinCleanup } }
        @{ Key = 'browsers'; Run = { Invoke-BrowserCacheCleanup } }
        @{ Key = 'devtools'; Run = { Invoke-DevToolCacheCleanup } }
        @{ Key = 'ai';       Run = { Invoke-AIToolCacheCleanup } }
        @{ Key = 'projects'; Run = { Invoke-ProjectFolderScan } }
        @{ Key = 'docker';   Run = { Invoke-DockerCleanup } }
    ) | Where-Object { $Skip -notcontains $_.Key }
    $phases = @($phases)

    Send-AppEvent @{ t = 'start'; dryRun = [bool]$DryRun; admin = (Test-IsAdmin)
                     phases = @($phases | ForEach-Object { $_.Key }); logPath = $LogPath
                     layout = @{ windows = $Script:WinDir; systemDrive = $Script:SystemDrive
                                 drives = @($Script:FixedDrives); profiles = @(Get-AllUserProfileDirs) } }
    Write-Log "Detected Windows at $($Script:WinDir); drives: $($Script:FixedDrives -join ' '); profiles: $(@(Get-AllUserProfileDirs).Count)" -Level INFO

    $idx = 0
    foreach ($phase in $phases) {
        $idx++
        $Script:CurrentPhase = $phase.Key
        Send-AppEvent @{ t = 'phase'; phase = $phase.Key; index = $idx; total = $phases.Count }
        try {
            & $phase.Run
        } catch {
            Write-Log "Unhandled error in '$($phase.Key)': $($_.Exception.Message)" -Level ERROR
        }
        Send-AppEvent @{ t = 'phaseDone'; phase = $phase.Key; index = $idx; total = $phases.Count }
    }
    $Script:CurrentPhase = ''

    $snapAfter  = Get-DriveFreeSnapshot
    $freedTotal = ($Script:Report.Values | Measure-Object Bytes -Sum).Sum
    if (-not $freedTotal) { $freedTotal = 0 }

    if ($AppMode) {
        Send-AppEvent @{
            t        = 'done'
            dryRun   = [bool]$DryRun
            freed    = [int64]$freedTotal
            seconds  = [int]((Get-Date) - $Script:StartTime).TotalSeconds
            logPath  = $LogPath
            drives   = @($snapBefore.Keys | ForEach-Object {
                            @{ root = $_; before = [int64]$snapBefore[$_]; after = [int64]$snapAfter[$_] } })
        }
        Write-Log "Cleanup utility finished. Reclaimed=$(Format-Size $freedTotal)" -Level OK -NoConsole
        return
    }

    Write-Summary -FreedTotal $freedTotal -SnapBefore $snapBefore -SnapAfter $snapAfter

    Write-Log "Cleanup utility finished. Reclaimed=$(Format-Size $freedTotal)" -Level OK -NoConsole

    if (-not $SkipConfirmation) {
        Write-Host "  Press any key to exit..." -ForegroundColor DarkGray
        try { [void][System.Console]::ReadKey($true) } catch { Read-Host | Out-Null }
    }
}

Invoke-Main
