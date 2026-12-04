# Speaks a short Thai phrase with a Thai male voice (Microsoft Pattara).
# Used by the UserPromptSubmit and Stop hooks in .claude/settings.local.json.
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('start', 'done')]
    [string]$Event
)

$text = @{
    start = 'เริ่มทำงาน'
    done  = 'ภารกิจเสร็จสิ้น'
}[$Event]

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]

# Windows PowerShell 5.1 cannot await WinRT operations directly, so convert them to .NET tasks.
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Wait-WinRtOperation($operation, [type]$resultType) {
    $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
    $null = $task.Wait(-1)
    $task.Result
}

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices |
    Where-Object { $_.Language -eq 'th-TH' -and $_.Gender -eq 'Male' } |
    Select-Object -First 1
if ($voice) { $synth.Voice = $voice }

$stream = Wait-WinRtOperation ($synth.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$size = [uint32]$stream.Size
$reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
$null = Wait-WinRtOperation ($reader.LoadAsync($size)) ([uint32])
$bytes = New-Object byte[] $size
$reader.ReadBytes($bytes)

$wav = New-Object System.IO.MemoryStream(, $bytes)
(New-Object System.Media.SoundPlayer($wav)).PlaySync()
