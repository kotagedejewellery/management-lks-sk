<!doctype html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <style>
        @page { margin: 13mm 11mm; }
        body { font-family: DejaVu Sans, sans-serif; color: #17313a; font-size: 9pt; }
        h1 { font-size: 16pt; margin: 0 0 5px; }
        h2 { font-size: 12pt; margin: 20px 0 5px; }
        p { margin: 4px 0; }
        .muted { color: #52646a; font-size: 8pt; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th { background: #edf3ee; text-align: left; }
        th, td { border-bottom: 1px solid #dce2dc; padding: 7px 6px; vertical-align: top; }
        thead { display: table-header-group; }
        tr { page-break-inside: avoid; }
        .department-table { font-size: 7pt; table-layout: fixed; }
        .department-table th, .department-table td { word-wrap: break-word; }
        .signature { display: table; width: 100%; margin-top: 24px; table-layout: fixed; }
        .signature div { display: table-cell; width: 50%; text-align: center; }
        .signature strong { display: block; margin: 30px 35px 0; border-top: 1px solid #17313a; }
        .signature-block { page-break-inside: avoid; }
        .signature .signature-qr { display: block; width: 72px; height: 72px; margin: 8px auto 0; }
        .signature .has-qr strong { margin-top: 6px; }
        .verification-note { margin-top: 12px; text-align: center; font-size: 7pt; }
    </style>
</head>
<body>
    @if($logoPath)<img src="{{ $logoPath }}" alt="Logo organisasi" style="height:38px; max-width:38px; float:left; margin-right:12px">@endif
    <h1>{{ $title }}</h1>
    <p>{{ $organizationName }} · {{ $period->name }} · {{ $period->start_date->format('d-m-Y') }} s.d. {{ $period->end_date->format('d-m-Y') }}</p>
    <p class="muted">{{ $period->status === 'closed' ? 'Hasil akhir' : 'Capaian sementara' }} · Dibuat {{ $generatedAt }}</p>
    @if($report === 'staff')
        @foreach(['ikhwan' => 'Ikhwan', 'akhwat' => 'Akhwat'] as $gender => $label)
            <h2>Staff {{ $label }}</h2>
            @foreach(['highest' => 'Tertinggi', 'lowest' => 'Terendah'] as $key => $heading)
                <p><strong>{{ $heading }}</strong> · {{ count($rankings[$gender][$key]) }} peserta</p>
                <table><thead><tr><th>Nama</th><th>Departemen</th><th>Jenis LKS</th><th>Nilai</th></tr></thead><tbody>
                @forelse($rankings[$gender][$key] as $row)
                    <tr><td>{{ $row['name'] }}</td><td>{{ $row['department'] ?: '—' }}</td><td>{{ $row['category'] === 'magang' ? 'Magang' : 'Reguler' }}</td><td>{{ number_format($row['final_percentage'], 1, ',', '.') }}%</td></tr>
                @empty<tr><td colspan="4">Tidak ada peserta dalam kelompok ini.</td></tr>@endforelse
                </tbody></table>
            @endforeach
        @endforeach
    @elseif($report === 'department')
        <h2>Rekap nilai peserta</h2>
        <table class="department-table"><thead><tr><th>Nama</th><th>Tim</th><th>Level / Jenis LKS</th><th>Total</th><th>Nilai akhir</th><th>Predikat</th><th>Ambang</th><th>Status</th><th>Rekomendasi</th></tr></thead><tbody>
        @forelse($rows as $row)
            <tr><td>{{ $row['name'] }}<br><span class="muted">{{ $row['gender'] === 'akhwat' ? 'Akhwat' : 'Ikhwan' }}</span></td><td>{{ $row['team'] ?: '—' }}</td><td>{{ $row['level'] === 'leader' ? 'Leader' : 'Staff' }} / {{ $row['category'] === 'magang' ? 'Magang' : 'Reguler' }}</td><td>{{ number_format($row['total_score'], 0, ',', '.') }}</td><td>{{ number_format($row['final_percentage'], 1, ',', '.') }}%</td><td>{{ $row['grade'] ?? '—' }}</td><td>{{ number_format($row['passing_threshold'], 0, ',', '.') }}%</td><td>{{ $row['final_status'] === 'tuntas' ? 'Tuntas' : 'Belum tuntas' }}</td><td>{{ $row['recommendation'] }}</td></tr>
        @empty<tr><td colspan="9">Tidak ada peserta dalam laporan ini.</td></tr>@endforelse
        </tbody></table>
        @foreach($activityColumns->chunk(6) as $activityChunk)
            <h2>Rincian aktivitas peserta</h2>
            <table class="department-table"><thead><tr><th>Nama</th>@foreach($activityChunk as $activity)<th>{{ $activity['name'] }}</th>@endforeach</tr></thead><tbody>
            @foreach($rows as $row)
                <tr><td>{{ $row['name'] }}</td>@foreach($activityChunk as $index => $activity)<td>{{ isset($row['activities'][$index]) ? number_format($row['activities'][$index]['percentage'], 0, ',', '.').'%' : '—' }}</td>@endforeach</tr>
            @endforeach
            </tbody></table>
        @endforeach
    @else
        <table><thead><tr><th>Nama</th><th>Departemen / Tim</th><th>Level / Jenis LKS</th><th>Nilai individu</th><th>Rata-rata tim</th><th>Ambang</th><th>Status</th></tr></thead><tbody>
        @forelse($rows as $row)
            <tr><td>{{ $row['name'] }}</td><td>{{ $row['department'] ?: '—' }} / {{ $row['team'] ?: '—' }}</td><td>{{ $row['level'] === 'leader' ? 'Leader' : 'Staff' }} / {{ $row['category'] === 'magang' ? 'Magang' : 'Reguler' }}</td><td>{{ number_format($row['final_percentage'], 1, ',', '.') }}%</td><td>{{ $teamAverages->has($row['user_id']) ? number_format($teamAverages->get($row['user_id']), 1, ',', '.').'%' : '—' }}</td><td>{{ number_format($row['passing_threshold'], 0, ',', '.') }}%</td><td>{{ $row['final_status'] === 'tuntas' ? 'Tuntas' : 'Belum tuntas' }}</td></tr>
        @empty<tr><td colspan="7">Tidak ada peserta dalam laporan ini.</td></tr>@endforelse
        </tbody></table>
    @endif
    <section class="signature-block"><p style="text-align:right; margin-top:24px">{{ $signatureDate }}</p>
    <section class="signature">@foreach($signatories as $signatory)<div class="{{ $verification ? 'has-qr' : '' }}"><p>{{ $loop->first ? 'Disetujui oleh,' : 'Diketahui oleh,' }}</p><p>{{ $signatory['title'] }}</p>@if($verification)<img class="signature-qr" src="{{ $verificationQrDataUri }}" alt="QR verifikasi rekap">@endif<strong>{{ $signatory['name'] }}</strong></div>@endforeach</section>
    <p class="verification-note">{{ $verification ? 'Verifikasi penerbitan: '.$verification->document_code : 'Dokumen sementara. QR tersedia setelah periode ditutup.' }}</p></section>
</body>
</html>
