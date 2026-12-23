# Generates one 16 kHz mono WAV per sentence with Windows' built-in voices, so the benchmark
# knows exactly when each sentence starts and ends.
Add-Type -AssemblyName System.Speech
$out = Join-Path $PSScriptRoot 'clips/tts'
New-Item -ItemType Directory -Force $out | Out-Null
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)

$sets = @{
  'en' = @{ voice = 'Microsoft Zira Desktop'; lines = @(
    'Good evening, and welcome back to the channel.',
    'Today we are cooking a simple noodle soup from Hanoi.',
    'First, slice the beef as thin as you possibly can.',
    'While the broth is boiling, toast the ginger and the onion.',
    'My grandmother always said the secret is patience.',
    'Add the fish sauce slowly, and taste it as you go.',
    'If the soup is too salty, a little sugar will fix it.',
    'Thank you for watching, and see you next week.'
  ) }
  'ja' = @{ voice = 'Microsoft Haruka Desktop'; lines = @(
    'みなさん、こんばんは。今日も見てくれてありがとう。',
    '今日は東京の小さなラーメン屋さんを紹介します。',
    'このお店は五十年前から同じ味を守っています。',
    'スープは豚骨と鶏ガラを十時間煮込んで作ります。',
    '店主の田中さんは毎朝四時に起きるそうです。',
    '一番人気は醤油ラーメンで、値段は八百円です。',
    '週末はいつも長い行列ができています。',
    'それでは、また来週お会いしましょう。'
  ) }
}

foreach ($lang in $sets.Keys) {
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $synth.SelectVoice($sets[$lang].voice)
  $i = 0
  foreach ($line in $sets[$lang].lines) {
    $synth.SetOutputToWaveFile((Join-Path $out ('{0}-{1:D2}.wav' -f $lang, $i)), $format)
    $synth.Speak($line)
    $i++
  }
  $synth.SetOutputToNull()
  $synth.Dispose()
  # Sentence texts, for the report.
  $sets[$lang].lines | Set-Content -Encoding utf8 (Join-Path $out "$lang.txt")
}
Write-Output 'done'
