<?php

namespace App\Http\Controllers\Lks;

use App\Http\Controllers\Controller;
use App\Models\LksDocumentVerification;
use App\Models\LksSummaryVerification;
use Illuminate\Http\Response;

class DocumentVerificationController extends Controller
{
    public function showSummary(LksSummaryVerification $verification): Response
    {
        $verification->loadMissing('period');
        abort_unless($verification->period->status === 'closed', 404);
        $hasNewer = $verification->scope_key === null ? null : LksSummaryVerification::query()
            ->where('period_id', $verification->period_id)
            ->where('scope_key', $verification->scope_key)
            ->where('issuance_order', '>', $verification->issuance_order)
            ->exists();

        return response()
            ->view('lks.document-verification', ['verification' => $verification, 'summary' => true, 'hasNewer' => $hasNewer])
            ->header('Cache-Control', 'no-store, private');
    }

    public function show(LksDocumentVerification $verification): Response
    {
        $verification->loadMissing('period');
        abort_unless($verification->period->status === 'closed', 404);

        return response()
            ->view('lks.document-verification', ['verification' => $verification])
            ->header('Cache-Control', 'no-store, private');
    }
}
