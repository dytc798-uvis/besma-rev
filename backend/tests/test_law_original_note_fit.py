import json

from app.modules.half_year_reviews import law_original


def test_short_notes_are_unchanged():
    for value in ['', '위험성평가 실시·개선 기록 확인', '해당없음: N/A']:
        text, size = law_original.fit_note(value, 177.45, 26.07)
        assert text == value
        assert size == law_original.fit_size(value, 177.45, 26.07)


def test_receipt_detail_cannot_block_a_recorded_finding():
    value = ('위험성평가표·근로자 의견청취대장 확인함 '
             '2026년 5월 21일 최초 위험성평가표 27쪽이 제출되었습니다 '
             '· 나머지 대장 칸은 비어 있습니다')
    text, size = law_original.fit_note(value, 177.45, 26.07)
    assert '비어 있습니다' in text
    assert '위험성평가표' in text
    assert size == law_original.fit_size(text, 177.45, 26.07)


def test_unbroken_long_note_keeps_the_adverse_finding_visible():
    value = '교육자료설명' * 200 + '관리감독자 법정교육 미이수'
    text, size = law_original.fit_note(value, 177.45, 26.07)
    assert '미이수' in text
    assert '…' in text
    assert size == law_original.fit_size(text, 177.45, 26.07)


def test_long_notes_fit_each_registered_native_row_and_keep_na():
    layout = json.loads((law_original.ROOT / 'layout.json').read_text('utf8'))
    for page in layout['pages']:
        width = page['xs'][5] - page['xs'][4] - 2
        for top, bottom in zip(page['ys'], page['ys'][1:]):
            value = '해당없음: ' + '자료에대한상세설명' * 100 + '추가 확인 필요'
            text, size = law_original.fit_note(value, width, bottom - top - 2)
            assert text.startswith('해당없음: ')
            assert '필요' in text
            assert size == law_original.fit_size(text, width, bottom - top - 2)
