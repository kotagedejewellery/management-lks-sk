<?php

namespace Tests\Unit;

use App\Services\LksSpreadsheetWriter;
use PHPUnit\Framework\TestCase;
use ZipArchive;

class LksSpreadsheetWriterTest extends TestCase
{
    public function test_user_text_is_not_a_formula_and_percentages_are_numeric(): void
    {
        $file = tempnam(sys_get_temp_dir(), 'lks-writer-test-');
        try {
            file_put_contents($file, (new LksSpreadsheetWriter())->write([['=1+1 & <test>', 90.5]]));
            $zip = new ZipArchive();
            $this->assertTrue($zip->open($file));
            $sheet = $zip->getFromName('xl/worksheets/sheet1.xml');
            $this->assertStringContainsString('<c t="inlineStr" s="1"><is><t xml:space="preserve">=1+1 &amp; &lt;test&gt;</t></is></c>', $sheet);
            $this->assertStringContainsString('<c t="n"><v>90.5</v></c>', $sheet);
            $this->assertStringContainsString('<cols>', $sheet);
            $this->assertStringContainsString('customWidth="1"', $sheet);
            $this->assertStringContainsString('wrapText="1"', $zip->getFromName('xl/styles.xml'));
            $this->assertStringNotContainsString('<f>', $sheet);
            $zip->close();
        } finally {
            unlink($file);
        }
    }
}
