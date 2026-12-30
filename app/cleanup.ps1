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
.PARAMETER IncludeDownloads
    Also remove large downloads that come back on demand: Chrome's
    on-device AI model, the Hugging Face cache, Playwright / Puppeteer
    browsers and the HyperFrames cache.
.PARAMETER ComponentCleanup
    Also run Windows' own component store cleanup (DISM
    /StartComponentCleanup). Installed updates can no longer be
    uninstalled afterwards. Needs administrator rights.
.PARAMETER DisableHibernation
    Also turn hibernation off (powercfg /hibernate off), which deletes
    hiberfil.sys. Hibernate and Fast Startup stop working; sleep still
    works. Undo with: powercfg /hibernate on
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
    [switch]$IncludeDownloads,
    [switch]$ComponentCleanup,
    [switch]$DisableHibernation,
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
        # Google Drive can mount the cloud as a "fixed" disk: never treat it as local.
        $roots = @([System.IO.DriveInfo]::GetDrives() |
                   Where-Object { $_.DriveType -eq [System.IO.DriveType]::Fixed -and $_.IsReady -and
                                  $_.VolumeLabel -notlike '*Google Drive*' } |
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
    Write-Host ("  Downloads : " + $IncludeDownloads + "   Component store: " + $ComponentCleanup + "   Hibernation off: " + $DisableHibernation) -ForegroundColor Gray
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

# --- Native walker -----------------------------------------------------------
# Measuring and deleting millions of files in interpreted PowerShell is slow
# (every file costs a function call), so the hot loops live in a small C#
# class compiled once per run. It talks to Win32 directly:
#   * one FindFirstFileEx pass gives name, attributes and size together
#   * every folder is walked ONCE, on several threads
#   * long paths (\\?\) work, junctions / symlinks are never followed
#   * while it works it streams running totals to the app, so the number on
#     screen moves in real time instead of jumping when a folder is finished
# If the compiler is unavailable (locked-down PCs) the script falls back to
# the plain PowerShell walker further down.
$Script:EngineSource = @'
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Sweep
{
    public sealed class Tally
    {
        public long Bytes;    // found (scan) or freed (clean)
        public long Files;    // files counted / deleted
        public long Errors;   // files or folders that are in use / not removable
        public List<string> Locked = new List<string>();

        internal void Fail(string path)
        {
            Interlocked.Increment(ref Errors);
            lock (Locked) { if (Locked.Count < 200) Locked.Add(path); }
        }
    }

    public static class Engine
    {
        const uint DIR = 0x10, REPARSE = 0x400, READONLY = 0x1, NORMAL = 0x80;
        const int MAX_PARALLEL_DEPTH = 5;
        static readonly IntPtr INVALID = new IntPtr(-1);
        static readonly ParallelOptions Opts = new ParallelOptions {
            MaxDegreeOfParallelism = Math.Min(8, Math.Max(2, Environment.ProcessorCount)) };

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct FIND_DATA
        {
            public uint Attributes;
            public uint c0, c1, a0, a1, w0, w1;
            public uint SizeHigh, SizeLow, r0, r1;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Name;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 14)] public string Alt;
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern IntPtr FindFirstFileExW(string name, int level, out FIND_DATA data, int op, IntPtr filter, int flags);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool FindNextFileW(IntPtr h, out FIND_DATA data);
        [DllImport("kernel32.dll")]
        static extern bool FindClose(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool DeleteFileW(string name);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool RemoveDirectoryW(string name);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool SetFileAttributesW(string name, uint attrs);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sec, uint disposition, uint flags, IntPtr template);
        [DllImport("kernel32.dll")]
        static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        static extern uint GetLongPathNameW(string shortPath, StringBuilder longPath, uint size);

        // ------------------------------------------------------------ helpers
        static string Long(string path)
        {
            if (path.StartsWith(@"\\?\", StringComparison.Ordinal)) return path;
            if (path.StartsWith(@"\\", StringComparison.Ordinal)) return @"\\?\UNC\" + path.Substring(2);
            return @"\\?\" + path;
        }

        static long Size(ref FIND_DATA d) { return ((long)d.SizeHigh << 32) | d.SizeLow; }

        static bool Stat(string path, out FIND_DATA d)
        {
            IntPtr h = FindFirstFileExW(Long(path), 1, out d, 0, IntPtr.Zero, 0);
            if (h == INVALID) return false;
            FindClose(h);
            return true;
        }

        // Would a delete succeed? Ask for DELETE access while sharing everything:
        // it fails exactly when another program holds the file without allowing
        // deletion (or we lack the right), and it never blocks that program.
        static bool CanDelete(string path)
        {
            IntPtr h = CreateFileW(Long(path), 0x00010000, 7, IntPtr.Zero, 3, 0x00200000, IntPtr.Zero);
            if (h == INVALID) return false;
            CloseHandle(h);
            return true;
        }

        // Opening a file is by far the slowest thing a scan can do: antivirus looks
        // at every open. Files under this size hold next to none of the space, so
        // they are only opened one by one in folders where we lack the right to
        // delete children (there, being removable cannot be taken for granted).
        const long PROBE_MIN = 64 * 1024;

        // May we delete whatever is in this folder? One cheap open per folder.
        static bool CanDeleteChildren(string dir)
        {
            IntPtr h = CreateFileW(Long(dir), 0x40, 7, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero);
            if (h == INVALID) return false;
            CloseHandle(h);
            return true;
        }

        /// <summary>Expands 8.3 short names (C:\Users\ADMINI~1 -> C:\Users\Administrator).</summary>
        public static string LongName(string path)
        {
            try
            {
                StringBuilder sb = new StringBuilder(1024);
                uint n = GetLongPathNameW(path, sb, (uint)sb.Capacity);
                if (n > 0 && n < sb.Capacity) return sb.ToString();
            }
            catch { }
            return path;
        }

        // ------------------------------------------------- live progress sink
        static readonly Stopwatch Clock = Stopwatch.StartNew();
        static string sinkHead;         // pre-built JSON prefix, null = silent
        static long baseBytes, baseItems, baseErrors, lastEmit;
        static bool sinkErrors;

        static string Json(string s)
        {
            StringBuilder sb = new StringBuilder(s.Length + 8);
            foreach (char c in s)
            {
                if (c == '"' || c == '\\') { sb.Append('\\').Append(c); }
                else if (c < ' ') { sb.Append("\\u").Append(((int)c).ToString("x4")); }
                else sb.Append(c);
            }
            return sb.ToString();
        }

        /// <summary>Stream running totals for the next Measure/Delete call as "stat" events.</summary>
        public static void SetSink(string phase, string section, long bytes, long items, long errors, bool countErrors)
        {
            baseBytes = bytes; baseItems = items; baseErrors = errors; sinkErrors = countErrors;
            sinkHead = "@@{\"t\":\"stat\",\"live\":true,\"phase\":\"" + Json(phase) + "\",\"section\":\"" + Json(section) + "\",";
        }

        public static void ClearSink() { sinkHead = null; progHead = null; }

        // Position inside the running Measure / FindArtifacts call. Every top-level path owns an
        // equal share, split again among its direct subfolders, so the bar keeps
        // moving while one big folder is measured.
        const long WHOLE = 1000000000;
        static string progHead;         // null = do not report
        static double progBase, progSpan;
        static long progDone;

        /// <summary>Report the next Measure / FindArtifacts call as the given slice (0..1) of the phase.</summary>
        public static void SetProgress(string phase, double from, double span)
        {
            progBase = from; progSpan = span; progDone = 0;
            progHead = "@@{\"t\":\"progress\",\"phase\":\"" + Json(phase) + "\",\"frac\":";
        }

        static void WriteProgress()
        {
            string head = progHead;
            if (head == null) return;
            double f = Math.Min(1.0, progBase + progSpan * Interlocked.Read(ref progDone) / WHOLE);
            Console.Out.WriteLine(head + f.ToString("0.####", System.Globalization.CultureInfo.InvariantCulture) + "}");
        }

        static void Advance(long share) { if (share > 0) Interlocked.Add(ref progDone, share); }

        static bool Due(int everyMs)
        {
            long now = Clock.ElapsedMilliseconds;
            long last = Interlocked.Read(ref lastEmit);
            if (now - last < everyMs) return false;
            return Interlocked.CompareExchange(ref lastEmit, now, last) == last;
        }

        static void Tick(Tally t)
        {
            string head = sinkHead;
            if (head == null || !Due(100)) return;
            long errors = baseErrors + (sinkErrors ? Interlocked.Read(ref t.Errors) : 0);
            try
            {
                Console.Out.WriteLine(head + "\"bytes\":" + (baseBytes + Interlocked.Read(ref t.Bytes))
                    + ",\"items\":" + (baseItems + Interlocked.Read(ref t.Files)) + ",\"errors\":" + errors + "}");
                WriteProgress();
            }
            catch { }
        }

        static void Each(List<string> items, int depth, Action<string> body)
        {
            if (items == null) return;
            if (items.Count > 1 && depth < MAX_PARALLEL_DEPTH) Parallel.ForEach(items, Opts, body);
            else foreach (string s in items) body(s);
        }

        // ------------------------------------------------------------ measure
        /// <summary>
        /// Total size of the given files / folders. With probe=true, files that
        /// are in use are left out (and counted in Errors), so the figure is
        /// what a clean can really free. Small files are taken to be free when
        /// their folder lets us delete from it: see PROBE_MIN.
        /// </summary>
        public static Tally Measure(string[] paths, bool probe)
        {
            Tally t = new Tally();
            if (paths == null || paths.Length == 0) return t;
            long share = WHOLE / paths.Length;
            ConcurrentDictionary<string, bool> trusted = new ConcurrentDictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
            Each(new List<string>(paths), 0, delegate(string p)
            {
                FIND_DATA d;
                if (!Stat(p, out d)) { Advance(share); return; }
                if ((d.Attributes & DIR) != 0)
                {
                    if ((d.Attributes & REPARSE) == 0) MeasureDir(p, probe, t, 1, share);
                    else Advance(share);
                }
                else
                {
                    long len = Size(ref d);
                    bool open = probe && len > 0;
                    if (open && len < PROBE_MIN)
                    {
                        int cut = p.LastIndexOf('\\');
                        open = cut <= 0 || !trusted.GetOrAdd(p.Substring(0, cut), CanDeleteChildren);
                    }
                    if (open && !CanDelete(p)) t.Fail(p);
                    else { Interlocked.Add(ref t.Bytes, len); Interlocked.Increment(ref t.Files); }
                    Advance(share);
                }
                Tick(t);
            });
            return t;
        }

        static void MeasureDir(string dir, bool probe, Tally t, int depth, long share)
        {
            List<string> subs = null;
            long bytes = 0, files = 0;
            int seen = 0;
            int trusted = -1;                               // -1 = not asked yet
            FIND_DATA d;
            IntPtr h = FindFirstFileExW(Long(dir) + @"\*", 1, out d, 0, IntPtr.Zero, 2);
            if (h == INVALID) { Advance(share); return; }   // access denied / vanished
            try
            {
                do
                {
                    // Keep the totals moving inside one huge flat folder too.
                    if ((++seen & 1023) == 0)
                    {
                        if (files > 0) { Interlocked.Add(ref t.Bytes, bytes); Interlocked.Add(ref t.Files, files); bytes = 0; files = 0; }
                        Tick(t);
                    }
                    if ((d.Attributes & DIR) != 0)
                    {
                        if (d.Name == "." || d.Name == ".." || (d.Attributes & REPARSE) != 0) continue;
                        if (subs == null) subs = new List<string>();
                        subs.Add(dir + "\\" + d.Name);
                    }
                    else
                    {
                        long len = Size(ref d);
                        if (len > 0 && probe)
                        {
                            if (len < PROBE_MIN && trusted < 0) trusted = CanDeleteChildren(dir) ? 1 : 0;
                            if (len >= PROBE_MIN || trusted == 0)
                            {
                                string f = dir + "\\" + d.Name;
                                if (!CanDelete(f)) { t.Fail(f); continue; }
                            }
                        }
                        bytes += len; files++;
                    }
                } while (FindNextFileW(h, out d));
            }
            finally { FindClose(h); }

            if (files > 0) { Interlocked.Add(ref t.Bytes, bytes); Interlocked.Add(ref t.Files, files); }
            // Only the first level splits its share; deeper folders report through it.
            long part = depth == 1 && subs != null ? share / subs.Count : 0;
            Tick(t);
            Each(subs, depth, delegate(string s) { MeasureDir(s, probe, t, depth + 1, part); });
            if (part == 0) Advance(share);
        }

        // ------------------------------------------------------------- delete
        /// <summary>
        /// Deletes the given files / folder trees in one pass. Bytes is what
        /// was actually freed; anything in use is skipped and counted in Errors.
        /// </summary>
        public static Tally Delete(string[] paths)
        {
            Tally t = new Tally();
            if (paths == null) return t;
            Each(new List<string>(paths), 0, delegate(string p)
            {
                FIND_DATA d;
                if (!Stat(p, out d)) return;                // already gone
                if ((d.Attributes & DIR) == 0) DeleteFileAt(p, d.Attributes, Size(ref d), t);
                else if ((d.Attributes & REPARSE) != 0) { if (!RemoveDirectoryW(Long(p))) t.Fail(p); }   // the link, never its target
                else DeleteDir(p, d.Attributes, t, 1);
                Tick(t);
            });
            return t;
        }

        static bool DeleteFileAt(string path, uint attrs, long len, Tally t)
        {
            string lp = Long(path);
            if ((attrs & READONLY) != 0) SetFileAttributesW(lp, NORMAL);
            if (!DeleteFileW(lp))
            {
                int err = Marshal.GetLastWin32Error();
                if (err != 2 && err != 3) { t.Fail(path); return false; }   // 2/3: someone else removed it
                return true;
            }
            Interlocked.Add(ref t.Bytes, len);
            Interlocked.Increment(ref t.Files);
            return true;
        }

        static bool DeleteDir(string dir, uint dirAttrs, Tally t, int depth)
        {
            List<string> subs = null;
            List<uint> subAttrs = null;
            int failed = 0, seen = 0;
            FIND_DATA d;
            IntPtr h = FindFirstFileExW(Long(dir) + @"\*", 1, out d, 0, IntPtr.Zero, 2);
            if (h == INVALID)
            {
                int err = Marshal.GetLastWin32Error();
                if (err == 2 || err == 3) return true;
                t.Fail(dir);
                return false;
            }
            try
            {
                do
                {
                    if ((d.Attributes & DIR) != 0)
                    {
                        if (d.Name == "." || d.Name == "..") continue;
                        string sub = dir + "\\" + d.Name;
                        if ((d.Attributes & REPARSE) != 0)
                        {
                            if (!RemoveDirectoryW(Long(sub))) { t.Fail(sub); failed = 1; }
                            continue;
                        }
                        if (subs == null) { subs = new List<string>(); subAttrs = new List<uint>(); }
                        subs.Add(sub); subAttrs.Add(d.Attributes);
                    }
                    else
                    {
                        if (!DeleteFileAt(dir + "\\" + d.Name, d.Attributes, Size(ref d), t)) failed = 1;
                        if ((++seen & 255) == 0) Tick(t);
                    }
                } while (FindNextFileW(h, out d));
            }
            finally { FindClose(h); }
            Tick(t);

            if (subs != null)
            {
                if (subs.Count > 1 && depth < MAX_PARALLEL_DEPTH)
                {
                    Parallel.For(0, subs.Count, Opts, delegate(int i)
                    {
                        if (!DeleteDir(subs[i], subAttrs[i], t, depth + 1)) Interlocked.Exchange(ref failed, 1);
                    });
                }
                else
                {
                    for (int i = 0; i < subs.Count; i++)
                        if (!DeleteDir(subs[i], subAttrs[i], t, depth + 1)) failed = 1;
                }
            }
            if (failed != 0) return false;                  // something inside stayed; so does the folder

            string lp = Long(dir);
            if (RemoveDirectoryW(lp)) return true;
            if ((dirAttrs & READONLY) != 0)
            {
                SetFileAttributesW(lp, dirAttrs & ~READONLY);
                if (RemoveDirectoryW(lp)) return true;
            }
            t.Fail(dir);
            return false;
        }

        // ----------------------------------------------------- artifact finder
        sealed class Finder
        {
            public HashSet<string> Skip, Targets, Critical;
            public string[] Personal;
            public bool NodeModules;
            public string Root;
            public List<string> Found = new List<string>();
            public long Dirs;

            bool IsCritical(string full)
            {
                if (Critical.Contains(full)) return true;
                foreach (string p in Personal)
                    if (full.Length > p.Length && full[p.Length] == '\\' && full.StartsWith(p, StringComparison.OrdinalIgnoreCase)) return true;
                return false;
            }

            public void Walk(string dir, int depth, long share)
            {
                List<string> subs = null;
                FIND_DATA d;
                // searchOp 1 = directories only (a hint; files are filtered below anyway)
                IntPtr h = FindFirstFileExW(Long(dir) + @"\*", 1, out d, 1, IntPtr.Zero, 2);
                if (h == INVALID) { Advance(share); return; }
                try
                {
                    do
                    {
                        if ((d.Attributes & DIR) == 0 || (d.Attributes & REPARSE) != 0) continue;
                        string name = d.Name;
                        if (name == "." || name == ".." || Skip.Contains(name)) continue;
                        string full = dir + "\\" + name;
                        if (Targets.Contains(name))
                        {
                            // A match is collected and never walked into.
                            if (NodeModules || !name.Equals("node_modules", StringComparison.OrdinalIgnoreCase))
                                lock (Found) Found.Add(full);
                            continue;
                        }
                        if (IsCritical(full)) continue;
                        if (subs == null) subs = new List<string>();
                        subs.Add(full);
                    } while (FindNextFileW(h, out d));
                }
                finally { FindClose(h); }

                long n = Interlocked.Increment(ref Dirs);
                if (Announce && Due(150))
                {
                    try { Console.Out.WriteLine("@@{\"t\":\"note\",\"msg\":\"" + Json("Indexing " + Root + "  (" + n.ToString("N0") + " folders)") + "\"}"); WriteProgress(); }
                    catch { }
                }
                long part = depth <= 1 && subs != null ? share / subs.Count : 0;
                Each(subs, depth, delegate(string s) { Walk(s, depth + 1, part); });
                if (part == 0) Advance(share);
            }
        }

        /// <summary>Emit "note" events while indexing (app mode).</summary>
        public static bool Announce;

        /// <summary>
        /// Finds build-artifact folders (.next, dist, node_modules...) under a root
        /// without ever walking into one, skipping VCS/system folders, links and
        /// anything protected.
        /// </summary>
        public static string[] FindArtifacts(string root, string[] skipNames, string[] targetNames,
                                             string[] criticalPaths, string[] personalRoots, bool nodeModules)
        {
            Finder f = new Finder();
            f.Skip = new HashSet<string>(skipNames ?? new string[0], StringComparer.OrdinalIgnoreCase);
            f.Targets = new HashSet<string>(targetNames ?? new string[0], StringComparer.OrdinalIgnoreCase);
            f.Critical = new HashSet<string>(criticalPaths ?? new string[0], StringComparer.OrdinalIgnoreCase);
            f.Personal = personalRoots ?? new string[0];
            f.NodeModules = nodeModules;
            f.Root = root;
            f.Walk(root.TrimEnd('\\'), 0, WHOLE);
            f.Found.Sort(StringComparer.OrdinalIgnoreCase);
            return f.Found.ToArray();
        }
    }
}
'@

$Script:HasEngine = $false
Send-AppEvent @{ t = 'note'; msg = 'Preparing the scanner' }
try {
    $engineClock = [System.Diagnostics.Stopwatch]::StartNew()
    Add-Type -TypeDefinition $Script:EngineSource -Language CSharp -ErrorAction Stop
    [Sweep.Engine]::Announce = [bool]$AppMode
    $Script:HasEngine = $true
    Write-Log "Engine ready in $($engineClock.ElapsedMilliseconds) ms" -Level DEBUG -NoConsole
} catch {
    Write-Log "Fast engine unavailable - using the slower built-in walker. ($($_.Exception.Message))" -Level WARN
}

# --- PowerShell fallback walker (only used when the engine cannot load) -------
function Get-FolderSizeLegacy {
    param([string]$Path)
    if (-not $Path) { return 0 }
    if ([System.IO.File]::Exists($Path)) {
        try { return [int64](New-Object System.IO.FileInfo($Path)).Length } catch { return 0 }
    }
    if (-not [System.IO.Directory]::Exists($Path)) { return 0 }

    [int64]$total = 0
    $reparse = [System.IO.FileAttributes]::ReparsePoint
    $stack = New-Object 'System.Collections.Generic.Stack[System.IO.DirectoryInfo]'
    $stack.Push((New-Object System.IO.DirectoryInfo($Path)))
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
        $fs = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::None)
        $fs.Close()
        return $true
    } catch { return $false }
}

function Get-DeletableSizeLegacy {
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

    [int64]$total = 0
    $reparse = [System.IO.FileAttributes]::ReparsePoint
    $stack = New-Object 'System.Collections.Generic.Stack[System.IO.DirectoryInfo]'
    $stack.Push((New-Object System.IO.DirectoryInfo($Path)))
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        $smallFree = $null
        try {
            foreach ($entry in $dir.EnumerateFileSystemInfos()) {
                if ($entry -is [System.IO.FileInfo]) {
                    $len = $entry.Length
                    if ($len -le 0) { continue }
                    # As in the engine: small files are not opened one by one. The
                    # first one shows whether we may delete in this folder at all.
                    if ($len -lt 64KB -and $smallFree) { $total += $len; continue }
                    $free = Test-FileFree $entry.FullName
                    if ($free) { $total += $len }
                    if ($len -lt 64KB -and $null -eq $smallFree) { $smallFree = $free }
                }
                elseif (($entry.Attributes -band $reparse) -eq 0) { $stack.Push($entry) }
            }
        } catch {}
    }
    return $total
}

# Delete a file or a whole folder tree. Returns $true when the path is gone.
function Remove-PathLegacy {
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
        [System.IO.Directory]::Delete($Path, $true)
        return $true
    } catch {}
    try {
        Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop
        return $true
    } catch { return $false }
}

# Size of a folder (or single file) in bytes. Never follows junctions/symlinks.
function Get-FolderSize {
    param([string]$Path)
    if (-not $Path) { return 0 }
    if ($Script:HasEngine) { return [int64]([Sweep.Engine]::Measure([string[]]@($Path), $false).Bytes) }
    return Get-FolderSizeLegacy -Path $Path
}

# The one place that measures (dry run) or deletes (live). Every path is
# walked exactly once, and running totals are streamed to the app while it
# works. Returns Bytes (found / actually freed), Files, Errors (in use) and
# the first few Locked paths.
function Invoke-Sweep {
    param(
        [string[]]$Paths,
        [Parameter(Mandatory)] [string]$Section,
        [switch]$MeasureOnly,     # measure even in a live run (nothing is deleted)
        [switch]$NoProbe          # count files that are in use too
    )
    $result = [pscustomobject]@{ Bytes = [int64]0; Files = [int64]0; Errors = [int64]0; Locked = @() }
    if (-not $Paths -or $Paths.Count -eq 0) { return $result }
    $measure = [bool]($DryRun -or $MeasureOnly)

    if ($Script:HasEngine) {
        # Measuring inside a clean is not cleaning yet: do not stream it as freed.
        if ($AppMode -and ($DryRun -or -not $MeasureOnly)) {
            $row = if ($Script:Report.Contains($Section)) { $Script:Report[$Section] } else { $null }
            $b = if ($row) { [int64]$row.Bytes } else { [int64]0 }
            $i = if ($row) { [int64]$row.Items } else { [int64]0 }
            $e = if ($row) { [int64]$row.Errors } else { [int64]0 }
            [Sweep.Engine]::SetSink([string]$Script:CurrentPhase, $Section, $b, $i, $e, (-not $measure))
            if ($DryRun) { [Sweep.Engine]::SetProgress([string]$Script:CurrentPhase, $Script:JobFrom, $Script:JobSpan) }
        }
        try {
            $t = if ($measure) { [Sweep.Engine]::Measure([string[]]$Paths, (-not $NoProbe)) }
                 else          { [Sweep.Engine]::Delete([string[]]$Paths) }
        } finally { [Sweep.Engine]::ClearSink() }
        $result.Bytes  = [int64]$t.Bytes
        $result.Files  = [int64]$t.Files
        $result.Errors = [int64]$t.Errors
        $result.Locked = @($t.Locked)
        return $result
    }

    foreach ($p in $Paths) {
        if ($measure) {
            $result.Bytes += $(if ($NoProbe) { Get-FolderSizeLegacy -Path $p } else { Get-DeletableSizeLegacy -Path $p })
            $result.Files++
            continue
        }
        $before = Get-FolderSizeLegacy -Path $p
        if (Remove-PathLegacy $p) {
            $result.Bytes += $before
            $result.Files++
        } else {
            $result.Bytes += [Math]::Max([int64]0, [int64]($before - (Get-FolderSizeLegacy -Path $p)))
            $result.Errors++
            $result.Locked += $p
        }
    }
    return $result
}

# One log line per target, written when it is finished.
function Write-SweepResult {
    param([string]$Path, $Result)
    $verb = if ($DryRun) { 'Found' } else { 'Cleaned' }
    $tail = if ($Result.Errors -gt 0) { ", $($Result.Errors) in use" } else { '' }
    $level = if ($Result.Bytes -gt 0 -or $Result.Errors -gt 0) { 'INFO' } else { 'DEBUG' }
    Write-Log "${verb}: $Path  ($(Format-Size $Result.Bytes), $($Result.Files) files$tail)" -Level $level
    $what = if ($DryRun) { 'In use, would skip' } else { 'Locked/skip' }
    foreach ($l in $Result.Locked) { Write-Log "  ${what}: $l" -Level DEBUG }
}

# --- Deferred work queue ------------------------------------------------------
# While a phase is being planned, Remove-FolderContents / Remove-Folder only
# queue their target. Invoke-Jobs then runs the queue, which lets the app show
# real progress inside a phase (job 7 of 31) instead of one jump per phase.
$Script:Jobs     = New-Object 'System.Collections.Generic.List[object]'
$Script:Deferred = $false
$Script:FracBase = 0.0     # share of the phase already spent before the queue runs
$Script:JobFrom  = 0.0     # the running job's slice of the phase: where it starts...
$Script:JobSpan  = 1.0     # ...and how much of the phase it is

function Send-Progress {
    param([double]$Fraction)
    Send-AppEvent @{ t = 'progress'; phase = $Script:CurrentPhase
                     frac = [Math]::Round([Math]::Min(1.0, [Math]::Max(0.0, $Fraction)), 4) }
}

function Invoke-Jobs {
    $jobs = @($Script:Jobs.ToArray())
    $Script:Jobs.Clear()
    if ($jobs.Count -eq 0) { return }
    $was = $Script:Deferred
    $Script:Deferred = $false
    try {
        $n = $jobs.Count
        for ($i = 0; $i -lt $n; $i++) {
            $j = $jobs[$i]
            $Script:JobSpan = (1 - $Script:FracBase) / $n
            $Script:JobFrom = $Script:FracBase + $Script:JobSpan * $i
            Send-Progress $Script:JobFrom
            try {
                if ($j.Kind -eq 'contents') { Remove-FolderContents -Path $j.Path -Section $j.Section -ExcludeNames $j.Exclude }
                else                        { Remove-Folder -Path $j.Path -Section $j.Section }
            } catch {
                Write-Log "Error on $($j.Path): $($_.Exception.Message)" -Level WARN
            }
        }
    } finally { $Script:Deferred = $was }
}

# Names directly inside $Path that need the full critical / protected checks.
# Those checks cost a few function calls per entry, which adds up to minutes in
# a Temp folder with a few hundred thousand loose files, and only these names
# can ever fail them: $Path itself has already passed Test-IsCriticalPath, so an
# entry can only be a critical folder itself, or be / contain a protected one.
function Get-GuardedNames {
    param([string]$Path)
    $names  = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    # The same folder can be spelled in 8.3 form ("ADMINI~1"): try every form.
    $forms  = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    [void]$forms.Add($Path.TrimEnd('\'))
    try { [void]$forms.Add([System.IO.Path]::GetFullPath($Path).TrimEnd('\')) } catch {}
    if ($Script:HasEngine) { foreach ($f in @($forms)) { [void]$forms.Add([Sweep.Engine]::LongName($f)) } }
    foreach ($guard in (@($Script:CriticalSet) + @($ProtectPaths))) {
        if (-not $guard) { continue }
        foreach ($f in $forms) {
            if ($guard.StartsWith($f + '\', [StringComparison]::OrdinalIgnoreCase)) {
                [void]$names.Add($guard.Substring($f.Length + 1).Split('\')[0])
            }
        }
    }
    return ,$names
}

# Remove everything inside a folder but keep the folder itself.
# Locked / in-use files are skipped without throwing.
function Remove-FolderContents {
    param(
        [Parameter(Mandatory)] [string]$Path,
        [Parameter(Mandatory)] [string]$Section,
        [string[]]$ExcludeNames = @()
    )
    if (-not [System.IO.Directory]::Exists($Path)) {
        Write-Log "Skip (not found): $Path" -Level DEBUG
        return
    }
    if ($Script:Deferred) {
        $Script:Jobs.Add([pscustomobject]@{ Kind = 'contents'; Path = $Path; Section = $Section; Exclude = $ExcludeNames })
        return
    }
    if (Test-IsCriticalPath $Path) {
        Write-Log "REFUSED critical path: $Path" -Level WARN
        return
    }

    # Skip duplicates - happens when env vars resolve to the same folder
    # (also when one of them uses an 8.3 short name).
    try { $canonical = [System.IO.Path]::GetFullPath($Path).TrimEnd('\') } catch { $canonical = $Path.TrimEnd('\') }
    if ($Script:HasEngine) { $canonical = [Sweep.Engine]::LongName($canonical) }
    if (-not $Script:ProcessedPaths.Add($canonical)) {
        Write-Log "Already processed: $canonical" -Level DEBUG
        return
    }

    Send-AppEvent @{ t = 'note'; msg = "$(if ($DryRun) { 'Scanning' } else { 'Cleaning' }): $Path" }

    $targets = New-Object 'System.Collections.Generic.List[string]'
    try { $entries = [System.IO.Directory]::GetFileSystemEntries($Path) } catch { $entries = @() }
    $guarded = Get-GuardedNames $Path
    foreach ($entry in $entries) {
        $name = [System.IO.Path]::GetFileName($entry)      # knows both \ and /
        if ($ExcludeNames.Count -gt 0 -and $ExcludeNames -contains $name) {
            Write-Log "  Excluded: $entry" -Level DEBUG
            continue
        }
        if (-not $guarded.Contains($name)) { $targets.Add($entry); continue }
        if (Test-IsCriticalPath $entry) {
            Write-Log "  Skipped critical: $entry" -Level DEBUG
            continue
        }
        if (Test-IsProtectedPath $entry) {
            Write-Log "  Protected: $entry" -Level DEBUG
            continue
        }
        $targets.Add($entry)
    }

    $r = Invoke-Sweep -Paths $targets.ToArray() -Section $Section
    Write-SweepResult -Path $Path -Result $r
    Add-Stat -Section $Section -Bytes $r.Bytes -Items $r.Files -Errors $(if ($DryRun) { 0 } else { $r.Errors })
}

# Remove a single folder (or file) entirely.
function Remove-Folder {
    param(
        [Parameter(Mandatory)] [string]$Path,
        [Parameter(Mandatory)] [string]$Section
    )
    if (-not (Test-Path -LiteralPath $Path)) { return }
    if ($Script:Deferred) {
        $Script:Jobs.Add([pscustomobject]@{ Kind = 'folder'; Path = $Path; Section = $Section; Exclude = @() })
        return
    }
    if (Test-IsCriticalPath $Path) {
        Write-Log "REFUSED critical path: $Path" -Level WARN
        return
    }
    if (Test-IsProtectedPath $Path) {
        Write-Log "Protected: $Path" -Level DEBUG
        return
    }

    Send-AppEvent @{ t = 'note'; msg = "$(if ($DryRun) { 'Scanning' } else { 'Removing' }): $Path" }
    $r = Invoke-Sweep -Paths @($Path) -Section $Section
    Write-SweepResult -Path $Path -Result $r
    Add-Stat -Section $Section -Bytes $r.Bytes -Items $r.Files -Errors $(if ($DryRun) { 0 } else { $r.Errors })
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

# Opt-in (-DisableHibernation): turning hibernation off is the only supported
# way to get rid of hiberfil.sys, which is usually several GB. Hibernate and
# Fast Startup stop working; "powercfg /hibernate on" brings both back.
function Invoke-HibernationCleanup {
    if (-not $DisableHibernation) { return }
    $section = 'Hibernation File'

    $file = Get-ChildItem -LiteralPath $Script:SystemDrive -Force -File -Filter 'hiberfil.sys' -ErrorAction SilentlyContinue |
            Select-Object -First 1
    if (-not $file) {
        Write-Log "Hibernation is already off (no hiberfil.sys)." -Level DEBUG
        return
    }
    $size = [int64]$file.Length

    if (-not (Test-IsAdmin)) {
        Write-Log "Turning off hibernation needs administrator rights - skipped ($(Format-Size $size))." -Level WARN
        if (-not $DryRun) { Add-Stat -Section $section -Errors 1 }
        return
    }
    if ($DryRun) {
        Write-Log "Found: $($file.FullName)  ($(Format-Size $size)) - hibernation would be turned off" -Level INFO
        Add-Stat -Section $section -Bytes $size -Items 1
        return
    }

    Send-AppEvent @{ t = 'note'; msg = 'Turning off hibernation' }
    $out = (& (Join-Path $Script:WinDir 'System32\powercfg.exe') /hibernate off 2>&1 | Out-String).Trim()
    $gone = -not (Get-ChildItem -LiteralPath $Script:SystemDrive -Force -File -Filter 'hiberfil.sys' -ErrorAction SilentlyContinue)
    if ($LASTEXITCODE -eq 0 -and $gone) {
        Write-Log "Hibernation turned off: removed hiberfil.sys ($(Format-Size $size)). Undo with: powercfg /hibernate on" -Level INFO
        Add-Stat -Section $section -Bytes $size -Items 1
    } else {
        Write-Log "Could not turn off hibernation (exit $LASTEXITCODE). $out" -Level WARN
        Add-Stat -Section $section -Errors 1
    }
}

# ---------------------------------------------------------------------------
# 5.  WINDOWS UPDATE CACHE  (requires service stop/start)
# ---------------------------------------------------------------------------
function Invoke-WindowsUpdateCacheCleanup {
    Write-Section "Windows Update Download Cache"

    $download = "$env:WINDIR\SoftwareDistribution\Download"
    $hasFiles = $false
    try {
        if ([System.IO.Directory]::Exists($download)) {
            foreach ($entry in [System.IO.Directory]::EnumerateFileSystemEntries($download)) { $hasFiles = $true; break }
        }
    } catch {}
    if (-not $hasFiles) {
        # Nothing to remove: stopping and restarting three services (which can
        # take the better part of a minute) would be wasted time.
        Write-Log "Windows Update cache is already empty." -Level DEBUG
        return
    }

    $services = @('wuauserv','bits','msiserver')
    $previous = @{}

    $prefix = if ($DryRun) { '[DRY] Would stop service: ' } else { 'Stopping service: ' }
    foreach ($svc in $services) {
        try {
            $s = Get-Service -Name $svc -ErrorAction Stop
            $previous[$svc] = $s.Status
            if ($s.Status -eq 'Running') {
                Write-Log "${prefix}$svc" -Level INFO
                if (-not $DryRun) {
                    # Stop-Service waits for ever on a service that is stuck stopping.
                    Stop-Service -Name $svc -Force -NoWait -ErrorAction SilentlyContinue
                    try { $s.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(20)) }
                    catch { Write-Log "$svc did not stop in time - files it holds are skipped." -Level WARN }
                }
            }
        } catch { Write-Log "Service not found: $svc" -Level DEBUG }
    }

    try {
        Remove-FolderContents -Path $download -Section 'Windows Update Cache'
        # catroot2 (the signature catalog database) and DataStore\Logs (the update
        # database's fixed-size journal) are deliberately left alone: Windows
        # recreates both within seconds, so deleting them frees nothing.
        Invoke-Jobs     # must finish before the services come back
    } finally {
        $rprefix = if ($DryRun) { '[DRY] Would restart service: ' } else { 'Restarting service: ' }
        foreach ($svc in $services) {
            if ($previous.ContainsKey($svc) -and $previous[$svc] -eq 'Running') {
                Write-Log "${rprefix}$svc" -Level INFO
                if (-not $DryRun) {
                    try {
                        $s = Get-Service -Name $svc -ErrorAction Stop
                        if ($s.Status -eq 'StopPending') { try { $s.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(20)) } catch {} }
                        $s.Refresh()
                        if ($s.Status -notin @('Running', 'StartPending')) { $s.Start() }     # does not wait
                    }
                    catch { Write-Log "Could not restart $svc - $($_.Exception.Message)" -Level WARN }
                }
            }
        }
    }
}

# Runs DISM, relays its progress to the app and returns its exit code and text.
# /English keeps the output parseable on every display language.
function Invoke-Dism {
    param([Parameter(Mandatory)] [string[]]$Arguments, [Parameter(Mandatory)] [string]$Note)
    $dism  = Join-Path $Script:WinDir 'System32\Dism.exe'
    $lines = New-Object 'System.Collections.Generic.List[string]'
    $inv   = [System.Globalization.CultureInfo]::InvariantCulture
    & $dism /Online /English @Arguments 2>&1 | ForEach-Object {
        $line = ([string]$_).Trim()
        if ($line -match '(\d{1,3}(?:\.\d+)?)%') {
            $pct = [double]::Parse($Matches[1], $inv)
            Send-Progress (0.5 + 0.5 * $pct / 100)
            Send-AppEvent @{ t = 'note'; msg = "$Note ($($Matches[1])%)" }
        } elseif ($line) { $lines.Add($line) }
    }
    return [pscustomobject]@{ Code = $LASTEXITCODE; Text = ($lines -join "`n") }
}

# Opt-in (-ComponentCleanup): let Windows remove superseded update components
# from WinSxS. This is Windows' own cleanup - Sweep never deletes inside WinSxS
# itself. Afterwards installed updates can no longer be uninstalled.
function Invoke-ComponentStoreCleanup {
    if (-not $ComponentCleanup) { return }
    Write-Section "Windows Component Store (old update files)"
    $section = 'Windows Component Store'

    if (-not (Test-IsAdmin)) {
        Write-Log "Component store cleanup needs administrator rights - skipped." -Level WARN
        if (-not $DryRun) { Add-Stat -Section $section -Errors 1 }
        return
    }

    if ($DryRun) {
        # Asking DISM for the size (/AnalyzeComponentStore) takes minutes and held
        # up every scan, so the scan leaves it out. The clean reports what it freed.
        Write-Log "Windows component store: will be cleaned; its size is only known afterwards." -Level INFO
        Add-Stat -Section $section
        return
    }

    Write-Log "Running: Dism /Online /Cleanup-Image /StartComponentCleanup (this can take 10+ minutes)" -Level INFO
    $before = Get-DriveFree -Root $Script:SystemDrive
    $r = Invoke-Dism -Arguments @('/Cleanup-Image', '/StartComponentCleanup') -Note 'Cleaning the Windows component store'
    $freed = [Math]::Max([int64]0, [int64]((Get-DriveFree -Root $Script:SystemDrive) - $before))
    if ($r.Code -eq 0) {
        Write-Log "Cleaned: Windows component store  ($(Format-Size $freed))" -Level INFO
        Add-Stat -Section $section -Bytes $freed -Items 1
    } else {
        Write-Log "Component store cleanup failed (exit $($r.Code)). $(($r.Text -split "`n" | Select-Object -Last 2) -join ' ')" -Level WARN
        Add-Stat -Section $section -Bytes $freed -Errors 1
    }
}

# ---------------------------------------------------------------------------
# 6.  RECYCLE BIN
# ---------------------------------------------------------------------------
function Invoke-RecycleBinCleanup {
    Write-Section "Recycle Bin"
    $section = 'Recycle Bin'

    # Clear-RecycleBin empties this account's bin only, so only that one is
    # measured. FAT drives may keep a single bin that is shared by everyone.
    $sid  = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $bins = @(foreach ($drive in $Script:FixedDrives) {
        $bin = Join-Path $drive '$Recycle.Bin'
        $own = Join-Path $bin $sid
        if ([System.IO.Directory]::Exists($own)) { $own }
        elseif ([System.IO.Directory]::Exists($bin) -and (New-Object System.IO.DriveInfo($drive)).DriveFormat -like '*FAT*') { $bin }
    })
    Send-AppEvent @{ t = 'note'; msg = 'Measuring the Recycle Bin' }
    # In a scan the total streams to the app as it grows; in a clean it is only
    # needed to report what Clear-RecycleBin freed.
    $r    = Invoke-Sweep -Paths $bins -Section $section -MeasureOnly -NoProbe
    $size = $r.Bytes
    Write-Log "Recycle Bin size: $(Format-Size $size)" -Level INFO

    if ($DryRun) {
        Add-Stat -Section $section -Bytes $size -Items $r.Files
        return
    }
    if ($size -le 0) {
        Add-Stat -Section $section      # already empty (only the per-drive desktop.ini is left)
        return
    }
    Send-AppEvent @{ t = 'note'; msg = 'Emptying the Recycle Bin' }
    try {
        Clear-RecycleBin -Force -ErrorAction Stop
        Add-Stat -Section $section -Bytes $size -Items $r.Files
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
            # Opt-in: the on-device AI model (about 4 GB). Chrome downloads it
            # again if its built-in AI features are left on.
            if ($IncludeDownloads) {
                Remove-Folder -Path (Join-Path $chromeRoot 'OptGuideOnDeviceModel') -Section 'Chrome AI Model'
            }
        }

        # ---- Store apps built on WebView2 (WhatsApp and others) ------------
        # Same Chromium cache folders as a browser; messages and sign-ins live
        # elsewhere and are not touched.
        $packages = Join-Path $u 'AppData\Local\Packages'
        if (Test-Path $packages) {
            Get-ChildItem $packages -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
                $webView = Join-Path $_.FullName 'LocalCache\EBWebView'
                if (-not [System.IO.Directory]::Exists($webView)) { return }
                Get-ChildItem $webView -Directory -Force -ErrorAction SilentlyContinue |
                    Where-Object { $_.Name -eq 'Default' -or $_.Name -like 'Profile*' } |
                    ForEach-Object {
                        foreach ($cache in @('Cache','Code Cache','GPUCache','Service Worker\CacheStorage','Service Worker\ScriptCache')) {
                            Remove-FolderContents -Path (Join-Path $_.FullName $cache) -Section 'Store App Web Cache'
                        }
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

    # The caches are removed straight from disk. Earlier versions also ran
    # "npm cache clean --force", "yarn cache clean" and "pnpm store prune"
    # first: they delete the very same folders, only one file at a time from
    # JavaScript, which took minutes on a large cache.

    # npm (default location, plus a custom "cache=" from the environment / .npmrc)
    Remove-FolderContents -Path "$env:LOCALAPPDATA\npm-cache"   -Section 'npm Cache'
    Remove-FolderContents -Path "$env:APPDATA\npm-cache"        -Section 'npm Cache'
    $npmCache = $env:npm_config_cache
    if (-not $npmCache) {
        $npmrc = Join-Path $env:USERPROFILE '.npmrc'
        if ([System.IO.File]::Exists($npmrc)) {
            try {
                foreach ($line in (Get-Content -LiteralPath $npmrc -ErrorAction Stop)) {
                    if ($line -match '^\s*cache\s*=\s*(.+?)\s*$') { $npmCache = $Matches[1].Trim('"').Trim("'") }
                }
            } catch {}
        }
    }
    # Only a folder that is clearly an npm cache (it holds npm's _cacache store).
    if ($npmCache) {
        $npmCache = ($npmCache -replace '/', '\').TrimEnd('\')
        try { $npmCache = [System.IO.Path]::GetFullPath($npmCache).TrimEnd('\') } catch {}
        if ($Script:HasEngine) { $npmCache = [Sweep.Engine]::LongName($npmCache) }
        # The default folders are queued whole above: do not count them twice.
        $default = @("$env:LOCALAPPDATA\npm-cache", "$env:APPDATA\npm-cache") -contains $npmCache
        if (-not $default -and $npmCache -match '^[A-Za-z]:\\' -and [System.IO.Directory]::Exists((Join-Path $npmCache '_cacache'))) {
            # A custom folder may hold other things too: npm's own folders only.
            foreach ($sub in @('_cacache', '_npx', '_logs', '_prebuilds')) {
                Remove-FolderContents -Path (Join-Path $npmCache $sub) -Section 'npm Cache'
            }
        }
    }

    # yarn
    Remove-FolderContents -Path "$env:LOCALAPPDATA\Yarn\Cache" -Section 'Yarn Cache'

    # pnpm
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

    # Opt-in: big downloads that come back the next time a tool asks for them.
    if ($IncludeDownloads) {
        Remove-FolderContents -Path "$env:LOCALAPPDATA\ms-playwright"    -Section 'Playwright Browsers'
        Remove-FolderContents -Path "$env:USERPROFILE\.cache\puppeteer"  -Section 'Puppeteer Browsers'
        Remove-FolderContents -Path "$env:USERPROFILE\.cache\hyperframes" -Section 'HyperFrames Cache'
        # Hugging Face models and datasets. The saved login token is kept.
        if ($env:HF_HOME) {
            # Often a general models folder that holds the user's own files as well.
            foreach ($sub in @('hub', 'xet')) { Remove-FolderContents -Path (Join-Path $env:HF_HOME $sub) -Section 'Hugging Face Cache' }
        } else {
            Remove-FolderContents -Path "$env:USERPROFILE\.cache\huggingface" -Section 'Hugging Face Cache' -ExcludeNames @('token','stored_tokens')
        }
    }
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

# VS Code-style editors keep each extension in "<publisher>.<name>-<version>"
# and list the ones in use in extensions.json. After an update the previous
# version's folder can stay behind; remove a folder only when the editor uses
# a NEWER version of the same extension.
function Remove-SupersededExtensions {
    param(
        [Parameter(Mandatory)] [string]$Path,
        [Parameter(Mandatory)] [string]$Section
    )
    $manifest = Join-Path $Path 'extensions.json'
    if (-not [System.IO.File]::Exists($manifest)) { return }
    try { $list = ConvertFrom-Json (Get-Content -LiteralPath $manifest -Raw -ErrorAction Stop) } catch { return }

    $rx = '^(?<id>.+?)-(?<ver>\d+\.\d+\.\d+)(?:[-.+].*)?$'
    $inUse = @{}
    foreach ($e in $list) {
        if ([string]$e.relativeLocation -match $rx) {
            $id = $Matches['id'].ToLowerInvariant(); $v = [version]$Matches['ver']
            if (-not $inUse.ContainsKey($id) -or $v -gt $inUse[$id]) { $inUse[$id] = $v }
        }
    }
    if ($inUse.Count -eq 0) { return }

    foreach ($dir in (Get-ChildItem -LiteralPath $Path -Directory -Force -ErrorAction SilentlyContinue)) {
        if ($dir.Name -notmatch $rx) { continue }
        $id = $Matches['id'].ToLowerInvariant(); $v = [version]$Matches['ver']
        if ($inUse.ContainsKey($id) -and $v -lt $inUse[$id]) {
            Remove-Folder -Path $dir.FullName -Section $Section
        }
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
        # Every other Electron app stages its downloaded installer in
        # "%LOCALAPPDATA%\<app>-updater" too (OpenCode, Antigravity, ...).
        # Sweep's own folder is left alone: it holds the update waiting to be
        # installed and the file the next small (differential) update builds on.
        Get-ChildItem (Join-Path $u 'AppData\Local') -Directory -Force -Filter '*-updater' -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -ne 'sweep-updater' } |
            ForEach-Object { Remove-FolderContents -Path $_.FullName -Section 'App Updaters' }

        # ---- Superseded editor extension versions --------------------------
        foreach ($rel in @('.vscode\extensions', '.vscode-insiders\extensions', '.cursor\extensions', '.windsurf\extensions', '.antigravity\extensions')) {
            Remove-SupersededExtensions -Path (Join-Path $u $rel) -Section 'Old Editor Extensions'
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
        # Cursor keeps every chat in one database that only ever grows. It also
        # holds the sign-in, so Cursor asks you to sign in again afterwards.
        $cursorState = Join-Path $u 'AppData\Roaming\Cursor\User\globalStorage'
        foreach ($name in @('state.vscdb','state.vscdb-wal','state.vscdb-shm','state.vscdb.backup')) {
            $targets += [pscustomobject]@{ Path = (Join-Path $cursorState $name); Section = 'Cursor History'; Keep = @() }
        }
    }
    $targets = @($targets | Where-Object { Test-Path -LiteralPath $_.Path })
    if (-not $targets) { return }

    if (-not $SkipConfirmation -and -not $DryRun) {
        $total = ($targets | ForEach-Object { Get-FolderSize -Path $_.Path } | Measure-Object -Sum).Sum
        Write-Host ""
        Write-Host "  AI chat/session history (OpenCode sessions, Claude Code transcripts, Cursor chats)" -ForegroundColor Yellow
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
    'vendor', '.pnpm', '.yarn',
    # Installed packages, app data and editor extensions: a "build" or "dist" in
    # there is the program itself (pip, for one, has a package called "build").
    'site-packages', 'dist-packages', 'AppData', 'ProgramData',
    '.vscode', '.vscode-insiders', '.cursor', '.windsurf', '.antigravity',
    # Game libraries, Store apps and old Windows copies: huge, and a "build" or
    # "dist" folder in there belongs to the program, not to a project.
    'SteamLibrary', 'steamapps', 'WindowsApps', 'XboxGames', 'Epic Games',
    'Windows.old', '$WinREAgent', '$Windows.~BT', '$Windows.~WS', 'WpSystem', 'DockerDesktopWSL'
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
    '.pnpm-store', 'FileHistory', 'WindowsImageBackup',
    'SteamLibrary', 'steamapps', 'WindowsApps', 'XboxGames', 'Epic Games',
    'Windows.old', '$WinREAgent', '$Windows.~BT', '$Windows.~WS', 'WpSystem', 'DockerDesktopWSL'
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

# Finds artifact folders without descending into them (so a node_modules tree
# with millions of files is never walked). Returns full paths.
function Find-DevArtifactFolders {
    param(
        [Parameter(Mandatory)] [string]$Root,
        [switch]$CollectNodeModules
    )

    if ($Script:HasEngine) {
        return @([Sweep.Engine]::FindArtifacts(
            $Root.TrimEnd('\'),
            [string[]]$Script:IndexSkipDirNames,
            [string[]]$Script:ArtifactDirNames,
            # Folders an earlier phase has done, and other scan roots, are not
            # entered again. (Kept out of CriticalSet: they may be cleaned.)
            [string[]](@($Script:CriticalSet) + @($Script:ProcessedPaths) + @($Script:ScanRoots)),
            [string[]]@($Script:PersonalPaths),
            [bool]$CollectNodeModules))
    }

    # PowerShell fallback: same rules, one thread.
    $results    = New-Object System.Collections.Generic.List[string]
    $stack      = New-Object System.Collections.Generic.Stack[string]
    $skipSet    = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    $targetSet  = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($n in $Script:IndexSkipDirNames) { [void]$skipSet.Add($n) }
    foreach ($n in $Script:ArtifactDirNames)   { [void]$targetSet.Add($n) }

    $stack.Push($Root)
    $dirsScanned = 0
    $watch = [System.Diagnostics.Stopwatch]::StartNew()
    while ($stack.Count -gt 0) {
        $current = $stack.Pop()
        $dirsScanned++
        if ($watch.ElapsedMilliseconds -ge 500) {
            Send-AppEvent @{ t = 'note'; msg = "Indexing $Root  ($dirsScanned folders)" }
            $watch.Restart()
        }
        try { $children = @((New-Object System.IO.DirectoryInfo($current)).EnumerateDirectories()) }
        catch { continue }

        foreach ($child in $children) {
            $name = $child.Name
            if ($skipSet.Contains($name)) { continue }
            # Never walk through junctions / symlinks: they can loop or point anywhere.
            if (($child.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
            if ($targetSet.Contains($name)) {
                if ($name -ne 'node_modules' -or $CollectNodeModules) { [void]$results.Add($child.FullName) }
                continue   # found a target - do NOT recurse into it
            }
            if (Test-IsCriticalPath $child.FullName) { continue }
            $stack.Push($child.FullName)
        }
    }
    return $results.ToArray()
}

# --- Source-control guard -----------------------------------------------------
# A folder named "build" or "dist" is not always a build output: some projects
# keep real files there (installer icons in build/, a published dist/). What git
# tracks is source, and so is what it neither tracks nor ignores: that has not
# been committed yet and exists nowhere else. Such a folder is left alone.
$Script:GitExe        = $null      # '' once we know git is not installed
$Script:RepoRootCache = @{}
$Script:ScanRoots     = @()

# The repository a path belongs to (nearest parent holding .git), or $null.
function Get-GitRepoRoot {
    param([string]$Path)
    $root   = $null
    $walked = New-Object 'System.Collections.Generic.List[string]'
    $dir    = [System.IO.Path]::GetDirectoryName($Path)
    while ($dir) {
        if ($Script:RepoRootCache.ContainsKey($dir)) { $root = $Script:RepoRootCache[$dir]; break }
        $walked.Add($dir)
        if (Test-Path -LiteralPath (Join-Path $dir '.git')) { $root = $dir; break }   # folder, or file in a worktree
        $dir = [System.IO.Path]::GetDirectoryName($dir)
    }
    foreach ($w in $walked) { $Script:RepoRootCache[$w] = $root }
    return $root
}

# Starts "git ls-files" for some folders of one repository. Nothing is awaited.
function Start-GitListing {
    param([string]$Root, [string[]]$Rels, [string[]]$Paths)
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName  = $Script:GitExe
    # noglob: "[x]" is a plain name. icase: the index may spell a folder differently.
    # safe.directory: repositories of another account (an old disk, a second user)
    # are read too. That is only sound because nothing their config names can run:
    # no fsmonitor here, no fetching below.
    $psi.Arguments = '--noglob-pathspecs --icase-pathspecs -c core.fsmonitor=false -c safe.directory=* -C "' + ($Root -replace '\\', '/') +
                     '" ls-files -z -c -o --exclude-standard --directory --no-empty-directory -- ' +
                     (($Rels | ForEach-Object { '"' + $_ + '"' }) -join ' ')
    $psi.UseShellExecute        = $false
    $psi.CreateNoWindow         = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError  = $true
    $psi.StandardOutputEncoding = New-Object System.Text.UTF8Encoding $false
    $psi.EnvironmentVariables['GIT_NO_LAZY_FETCH']  = '1'
    $psi.EnvironmentVariables['GIT_ALLOW_PROTOCOL'] = 'none'
    $proc = [System.Diagnostics.Process]::Start($psi)
    return [pscustomobject]@{ Proc = $proc; Rels = $Rels; Paths = $Paths
                              Out = $proc.StandardOutput.ReadToEndAsync(); Err = $proc.StandardError.ReadToEndAsync() }
}

# Of the given folders, those that must be kept: path -> reason. Git is asked
# once per repository (not once per folder), a few repositories at a time.
# Outside a repository nothing can be tracked. When git cannot answer (it is not
# installed, fails or hangs) a folder that may hold source is kept.
function Get-TrackedFolders {
    param([string[]]$Paths)
    $keep = New-Object 'System.Collections.Generic.Dictionary[string,string]' ([System.StringComparer]::OrdinalIgnoreCase)
    if (-not $Paths) { return ,$keep }
    $unsure    = 'git could not check it'
    $ambiguous = @('build', 'dist', 'out')      # every other name is always generated
    if ($null -eq $Script:GitExe) {
        $g = Get-Command git.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        $Script:GitExe = if ($g) { $g.Source } else { '' }
        $default = Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'Git\cmd\git.exe'
        if (-not $g -and [System.IO.File]::Exists($default)) { $Script:GitExe = $default }
    }
    # A clone or worktree that happens to be called "build": never ours to delete.
    foreach ($p in $Paths) {
        if (Test-Path -LiteralPath (Join-Path $p '.git')) { $keep[$p] = 'is a git repository of its own' }
    }
    if (-not $Script:GitExe) {
        foreach ($p in $Paths) {
            if (-not $keep.ContainsKey($p) -and $ambiguous -contains [System.IO.Path]::GetFileName($p) -and (Get-GitRepoRoot $p)) { $keep[$p] = $unsure }
        }
        return ,$keep
    }

    $byRepo = [ordered]@{}
    foreach ($p in $Paths) {
        $root = Get-GitRepoRoot $p
        if (-not $root) { continue }
        if (-not $byRepo.Contains($root)) { $byRepo[$root] = New-Object 'System.Collections.Generic.List[string]' }
        $byRepo[$root].Add($p)
    }

    # A command line holds 32k characters, so a repository may need several calls.
    $calls = New-Object 'System.Collections.Generic.List[object]'
    foreach ($root in $byRepo.Keys) {
        $rels = @(); $full = @(); $len = 0
        foreach ($p in $byRepo[$root]) {
            $rel = $p.Substring($root.Length).TrimStart('\') -replace '\\', '/'
            if ($full.Count -and $len + $rel.Length -gt 20000) {
                $calls.Add(@{ Root = $root; Rels = $rels; Paths = $full }); $rels = @(); $full = @(); $len = 0
            }
            $rels += $rel; $full += $p; $len += $rel.Length + 3
        }
        $calls.Add(@{ Root = $root; Rels = $rels; Paths = $full })
    }

    $width  = [Math]::Min(6, [Math]::Max(2, [Environment]::ProcessorCount))
    for ($i = 0; $i -lt $calls.Count; $i += $width) {
        Send-AppEvent @{ t = 'note'; msg = "Checking which build folders belong to git ($($i + 1) of $($calls.Count))" }
        $running = @()
        foreach ($c in $calls.GetRange($i, [Math]::Min($width, $calls.Count - $i))) {
            try { $running += Start-GitListing -Root $c.Root -Rels $c.Rels -Paths $c.Paths }
            catch { foreach ($p in $c.Paths) { $keep[$p] = $unsure } }
        }
        $clock = [System.Diagnostics.Stopwatch]::StartNew()
        foreach ($j in $running) {
            $ok = $false; $text = ''
            try {
                $left = [int][Math]::Max(0, 30000 - $clock.ElapsedMilliseconds)
                if ($j.Proc.WaitForExit($left) -and $j.Out.Wait(5000)) { $ok = ($j.Proc.ExitCode -eq 0); $text = $j.Out.Result }
                else { try { $j.Proc.Kill() } catch {} }
            } catch { $ok = $false }
            if (-not $ok) { foreach ($p in $j.Paths) { $keep[$p] = $unsure }; continue }
            if (-not $text) { continue }                    # the usual case: nothing tracked
            $tracked = $text.Split([char]0)
            $known = $false
            for ($k = 0; $k -lt $j.Rels.Count; $k++) {
                $rel = $j.Rels[$k]
                foreach ($t in $tracked) {
                    # "node_modules/": a whole folder git does not know. Not
                    # ignored either, but with such a name it is still generated.
                    if ($t.Length -eq $rel.Length + 1 -and $t[$rel.Length] -eq '/' -and $t.StartsWith($rel, [StringComparison]::OrdinalIgnoreCase) -and
                        $ambiguous -notcontains $rel.Substring($rel.LastIndexOf('/') + 1)) { $known = $true; continue }
                    # A submodule or tracked link is listed as the folder itself.
                    if ($t.StartsWith($rel, [StringComparison]::OrdinalIgnoreCase) -and ($t.Length -eq $rel.Length -or $t[$rel.Length] -eq '/')) {
                        $keep[$j.Paths[$k]] = 'holds files tracked by git or not committed yet'
                        break
                    }
                }
            }
            # Git found something but no name matched: keep them all, do not guess.
            if (-not $known -and -not @($j.Paths | Where-Object { $keep.ContainsKey($_) }).Count) { foreach ($p in $j.Paths) { $keep[$p] = $unsure } }
        }
    }
    return ,$keep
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
    $ScanPaths = $ScanPaths | Where-Object { Test-Path -LiteralPath $_ } | Sort-Object -Unique
    # Leave out what an earlier phase has already done (a Temp folder or package
    # cache on a second drive): walking it again would also count it twice.
    $ScanPaths = @($ScanPaths | Where-Object {
        $r = $_.TrimEnd('\'); $done = $false
        foreach ($p in $Script:ProcessedPaths) {
            if ($r -ieq $p -or $r.StartsWith($p + '\', [StringComparison]::OrdinalIgnoreCase)) { $done = $true; break }
        }
        -not $done })
    $Script:ScanRoots = @($ScanPaths | ForEach-Object { $_.TrimEnd('\') })
    if (-not $ScanPaths) {
        Write-Log "No project folders detected. Skipping scan." -Level WARN
        return
    }

    Write-Log "Scanning $($ScanPaths.Count) location(s):" -Level INFO
    foreach ($p in $ScanPaths) { Write-Log "  -> $p" -Level INFO }

    # Step 1 - index candidates with the fast skip-aware walker. Indexing is
    # the first half of this phase's progress, removing the second.
    $seen       = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    $candidates = New-Object System.Collections.Generic.List[string]
    $roots = @($ScanPaths)
    for ($ri = 0; $ri -lt $roots.Count; $ri++) {
        $root = $roots[$ri]
        Send-Progress (0.5 * $ri / $roots.Count)
        Send-AppEvent @{ t = 'note'; msg = "Indexing $root" }
        if ($Script:HasEngine -and $AppMode) { [Sweep.Engine]::SetProgress([string]$Script:CurrentPhase, 0.5 * $ri / $roots.Count, 0.5 / $roots.Count) }
        try {
            $found = @(Find-DevArtifactFolders -Root $root -CollectNodeModules:$IncludeNodeModules)
            # Overlapping scan roots must not list (and count) a folder twice.
            foreach ($f in $found) { if ($seen.Add($f)) { [void]$candidates.Add($f) } }
            Write-Log "Indexed $root - $($found.Count) candidate(s)" -Level $(if ($found.Count) { 'INFO' } else { 'DEBUG' })
        } catch {
            Write-Log "Index error on $root - $($_.Exception.Message)" -Level WARN
        } finally { if ($Script:HasEngine) { [Sweep.Engine]::ClearSink() } }
    }
    $Script:FracBase = 0.5
    Send-Progress 0.5
    Write-Log "Total candidates: $($candidates.Count)" -Level INFO

    # Step 2 - confirm node_modules removal once for the whole batch.
    $removeNodeModules = [bool]$IncludeNodeModules
    $nm = @($candidates | Where-Object { [System.IO.Path]::GetFileName($_) -ieq 'node_modules' })
    if ($nm.Count -gt 0 -and $removeNodeModules -and -not $SkipConfirmation) {
        $totalNm = ($nm | ForEach-Object { Get-FolderSize -Path $_ } | Measure-Object -Sum).Sum
        Write-Host ""
        Write-Host "  Found $($nm.Count) node_modules folders ($(Format-Size $totalNm))." -ForegroundColor Yellow
        $ans = Read-Host "  Delete all node_modules folders? (y/N)"
        if ($ans -notmatch '^[Yy]') {
            Write-Log "User declined node_modules removal." -Level INFO
            $removeNodeModules = $false
        }
    }

    # Step 3 - queue every candidate; the queue reports progress as it runs.
    $wanted = @($candidates | Where-Object {
        ($removeNodeModules -or [System.IO.Path]::GetFileName($_) -ine 'node_modules') -and -not (Test-IsCriticalPath $_) -and
        # The program itself: an unpacked Electron app, the Go toolchain's sources.
        $_ -notmatch '\\resources\\app\\(out|dist|build|node_modules)$' -and $_ -notmatch '\\src\\(go\\build|cmd\\dist)$' })
    $keep = Get-TrackedFolders -Paths $wanted
    foreach ($c in $wanted) {
        $name = [System.IO.Path]::GetFileName($c)
        if ($keep.ContainsKey($c)) {
            Write-Log "Kept ($($keep[$c])): $c" -Level INFO
            continue
        }

        $section = if ($name -ieq 'node_modules') { 'node_modules' } else { "Project: $name" }
        Remove-Folder -Path $c -Section $section
    }
}

# ---------------------------------------------------------------------------
# 10. DOCKER CLEANUP
# ---------------------------------------------------------------------------
function Invoke-DockerCleanup {
    if ($NoDocker) { return }

    $docker = Get-Command docker -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $docker) {
        Write-Log "Docker not installed - skipping." -Level DEBUG
        return
    }

    Write-Section "Docker Cleanup"

    # A scan reports no size for Docker, so it never has to talk to the daemon
    # (which can keep a caller waiting forever while Docker Desktop starts).
    if ($DryRun) {
        Write-Log "[DRY] Would run: docker system prune -a -f"  -Level INFO
        Write-Log "[DRY] Would run: docker volume prune -f"     -Level INFO
        return
    }

    # Verify the daemon is reachable, without waiting on it for ever.
    Send-AppEvent @{ t = 'note'; msg = 'Checking Docker' }
    $ready = $false
    try {
        $probe = Start-Process -FilePath $docker.Source -ArgumentList 'info' -WindowStyle Hidden -PassThru -ErrorAction Stop
        $null = $probe.Handle       # keeps ExitCode readable after the process ends
        if ($probe.WaitForExit(30000)) { $ready = ($probe.ExitCode -eq 0) }
        else { try { $probe.Kill() } catch {} }
    } catch {}
    if (-not $ready) {
        Write-Log "Docker daemon not running or not answering - skipping." -Level WARN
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
        @{ Key = 'system';   Run = { Invoke-WindowsTempCleanup; Invoke-HibernationCleanup } }
        @{ Key = 'update';   Run = { Invoke-WindowsUpdateCacheCleanup; Invoke-ComponentStoreCleanup } }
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
        $Script:Jobs.Clear()
        $Script:FracBase = 0.0
        $Script:JobFrom  = 0.0
        $Script:JobSpan  = 1.0
        $Script:Deferred = $true
        try {
            & $phase.Run        # plans the phase: targets are queued, not processed yet
            Invoke-Jobs         # ...and are processed here, reporting progress
        } catch {
            Write-Log "Unhandled error in '$($phase.Key)': $($_.Exception.Message)" -Level ERROR
        } finally {
            $Script:Deferred = $false
            $Script:Jobs.Clear()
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
