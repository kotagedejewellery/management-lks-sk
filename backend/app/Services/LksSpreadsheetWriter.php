<?php

namespace App\Services;

use RuntimeException;
use ZipArchive;

class LksSpreadsheetWriter
{
    /** @param list<list<string|int|float|null>> $rows */
    public function write(array $rows): string
    {
        $widths = [];
        foreach ($rows as $row) {
            foreach ($row as $column => $value) {
                $length = max(array_map(fn (string $line): int => mb_strwidth($line, 'UTF-8'), explode("\n", (string) $value)));
                $widths[$column] = max($widths[$column] ?? 12, min(50, $length + 2));
            }
        }
        ksort($widths);
        $sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>';
        foreach ($widths as $column => $width) {
            $sheet .= '<col min="'.($column + 1).'" max="'.($column + 1).'" width="'.$width.'" customWidth="1"/>';
        }
        $sheet .= '</cols><sheetData>';
        foreach ($rows as $index => $row) {
            $lines = 1;
            foreach ($row as $column => $value) {
                if (! is_string($value)) continue;
                $textLines = 0;
                foreach (explode("\n", $value) as $line) {
                    $lineWidth = mb_strwidth($line, 'UTF-8');
                    $textLines += max(1, (int) ceil($lineWidth / max(1, $widths[$column] - 2))) + ($lineWidth > $widths[$column] - 2 ? 1 : 0);
                }
                $lines = max($lines, $textLines);
            }
            $height = $lines > 1 ? ' ht="'.min(409, $lines * 15).'" customHeight="1"' : '';
            $sheet .= '<row r="'.($index + 1).'"'.$height.'>';
            foreach ($row as $value) {
                if (is_int($value) || is_float($value)) {
                    $sheet .= '<c t="n"><v>'.$value.'</v></c>';
                } else {
                    $safe = preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', (string) $value) ?? '';
                    $sheet .= '<c t="inlineStr" s="1"><is><t xml:space="preserve">'.htmlspecialchars($safe, ENT_XML1 | ENT_QUOTES, 'UTF-8').'</t></is></c>';
                }
            }
            $sheet .= '</row>';
        }
        $sheet .= '</sheetData></worksheet>';
        $path = tempnam(sys_get_temp_dir(), 'lks-xlsx-');
        if ($path === false) throw new RuntimeException('File Excel tidak dapat disiapkan.');
        try {
            $zip = new ZipArchive();
            if ($zip->open($path, ZipArchive::OVERWRITE) !== true) throw new RuntimeException('File Excel tidak dapat dibuat.');
            $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
            $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
            $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Rekap" sheetId="1" r:id="rId1"/></sheets></workbook>');
            $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
            $zip->addFromString('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
            $zip->addFromString('xl/worksheets/sheet1.xml', $sheet);
            if (! $zip->close()) throw new RuntimeException('File Excel tidak dapat disimpan.');
            $result = file_get_contents($path);
            if ($result === false) throw new RuntimeException('File Excel tidak dapat dibaca.');
            return $result;
        } finally {
            unlink($path);
        }
    }
}
