import { useState, type Dispatch, type SetStateAction } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { examinationsApi } from '@/api/examinations.api';
import { laboratoriesApi } from '@/api/laboratories.api';
import { Button, Input, Select, Textarea, useToast } from '@/components/basic';
import { LabTestOrder, MedicalRecord } from '@/types/models';
import { LAB_RESULT_FLAG_LABEL_VI, LabResultFlag, LabTestStatus } from '@/types/enums';
import { formatDateTime } from '@/utils/format';
import { getMeaningfulLabResultText } from '@/utils/lab-result';
import { LAB_TEST_STATUS_LABEL_VI, labResultFlagClasses } from '@/utils/labels';
import { extractApiMessage } from '../api-utils';
import { Section } from '../Section';

export function LabTestsSection({ record, readOnly }: { record: MedicalRecord; readOnly: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const examination = record.examination ?? null;
  const labTests = record.labTestOrders ?? [];
  const [testName, setTestName] = useState('');

  const addMutation = useMutation({
    mutationFn: () => examinationsApi.addLabTest(examination!.id, testName),
    onSuccess: () => {
      setTestName('');
      toast.show('Đã chỉ định xét nghiệm - yêu cầu đã vào hàng chờ xét nghiệm', 'success');
      void queryClient.invalidateQueries({ queryKey: ['medical-record'] });
    },
    onError: (error) => toast.show(extractApiMessage(error) ?? 'Thêm thất bại', 'error'),
  });

  return (
    <Section title="Xét nghiệm">
      {labTests.length === 0 ? (
        <p className="text-sm text-muted">Chưa chỉ định xét nghiệm nào.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {labTests.map((test) => (
            <LabTestRow key={test.id} test={test} readOnly={readOnly} />
          ))}
        </div>
      )}

      {!readOnly &&
        (examination ? (
          <form
            className="mt-4 flex flex-wrap items-end gap-2 border-t border-border pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (testName.trim()) addMutation.mutate();
            }}
          >
            <Input
              label="Tên xét nghiệm"
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
            />
            <Button type="submit" loading={addMutation.isPending} disabled={!testName.trim()}>
              Chỉ định xét nghiệm
            </Button>
          </form>
        ) : (
          <p className="mt-4 border-t border-border pt-4 text-sm text-muted">
            Cần lưu sinh hiệu trước khi chỉ định xét nghiệm.
          </p>
        ))}
    </Section>
  );
}

function LabTestRow({ test, readOnly }: { test: LabTestOrder; readOnly: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<LabResultLine[]>([]);
  const [resultText, setResultText] = useState(getMeaningfulLabResultText(test.resultText) ?? '');

  const results = test.results ?? [];
  const meaningfulResultText = getMeaningfulLabResultText(test.resultText);
  const hasRecordedResult = results.length > 0 || Boolean(meaningfulResultText);
  const isCompletedWithoutDetail = test.status === LabTestStatus.COMPLETED && !hasRecordedResult;
  const validRows = rows.filter((row) => row.parameter.trim() && row.value.trim());
  const canSave = validRows.length > 0 || Boolean(getMeaningfulLabResultText(resultText));

  const saveMutation = useMutation({
    mutationFn: () =>
      laboratoriesApi.saveResults(test.id, {
        resultText: getMeaningfulLabResultText(resultText) ?? undefined,
        results: validRows.map((row) => ({
          parameter: row.parameter.trim(),
          value: Number(row.value),
          unit: row.unit || undefined,
          referenceMin: row.referenceMin === '' ? null : Number(row.referenceMin),
          referenceMax: row.referenceMax === '' ? null : Number(row.referenceMax),

          flag: row.flag === '' ? undefined : (row.flag as LabResultFlag),
        })),
      }),
    onSuccess: () => {
      toast.show('Đã lưu kết quả xét nghiệm', 'success');
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['medical-record'] });
    },
    onError: (error) => toast.show(extractApiMessage(error) ?? 'Lưu kết quả thất bại', 'error'),
  });

  function startEditing() {
    setRows(
      results.length > 0
        ? results.map((result) => ({
            parameter: result.parameter,
            value: String(result.value),
            unit: result.unit ?? '',
            referenceMin: result.referenceMin === null ? '' : String(result.referenceMin),
            referenceMax: result.referenceMax === null ? '' : String(result.referenceMax),
            flag: result.flagOverridden ? result.flag : '',
          }))
        : [{ ...EMPTY_RESULT_LINE }],
    );
    setResultText(meaningfulResultText ?? '');
    setEditing(true);
  }

  return (
    <div className="rounded border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{test.testName}</p>
          <p className="text-xs text-muted">
            {LAB_TEST_STATUS_LABEL_VI[test.status]}
            {hasRecordedResult && test.resultDate
              ? ` · Có kết quả ${formatDateTime(test.resultDate)}`
              : isCompletedWithoutDetail
                ? ` · Chưa ghi nhận chi tiết kết quả${test.resultDate ? ` (${formatDateTime(test.resultDate)})` : ''}`
                : ''}
            {test.technician ? ` · KTV ${test.technician.fullName}` : ''}
          </p>
        </div>
        {!readOnly && !editing && (
          <Button type="button" variant="secondary" size="sm" onClick={startEditing}>
            {hasRecordedResult ? 'Sửa kết quả' : 'Nhập kết quả'}
          </Button>
        )}
      </div>

      {!editing && results.length > 0 && (
        <div className="overflow-x-auto">
          <table className="mt-3 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-1 pr-3 font-medium whitespace-nowrap">Chỉ số</th>
                <th className="py-1 pr-3 text-right font-medium whitespace-nowrap">Giá trị</th>
                <th className="py-1 pr-3 font-medium whitespace-nowrap">Đơn vị</th>
                <th className="py-1 pr-3 font-medium whitespace-nowrap">Tham chiếu</th>
              </tr>
            </thead>
            <tbody>
              {results.map((result) => (
                <tr key={result.id} className="border-b border-border/60">
                  <td className="py-1 pr-3 font-medium text-foreground whitespace-nowrap">{result.parameter}</td>
                  <td className="py-1 pr-3 text-right tabular-nums whitespace-nowrap">
                    <span className={`rounded px-1.5 py-0.5 ${labResultFlagClasses(result.flag)}`}>
                      {result.value}
                    </span>
                  </td>
                  <td className="py-1 pr-3 text-muted whitespace-nowrap">{result.unit ?? '—'}</td>
                  <td className="py-1 pr-3 text-xs text-muted whitespace-nowrap">
                    {result.referenceMin ?? '—'} – {result.referenceMax ?? '—'}
                    {result.flagOverridden ? ' · KTV ghi đè' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!editing && meaningfulResultText && <p className="mt-2 text-sm">{meaningfulResultText}</p>}
      {!editing && !hasRecordedResult && !isCompletedWithoutDetail && (
        <p className="mt-2 text-sm text-muted">Chưa có kết quả.</p>
      )}

      {!readOnly && editing && (
        <form
          className="mt-3 flex flex-col gap-2 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSave) {
              toast.show('Vui lòng nhập ít nhất một chỉ số hoặc mô tả kết quả.', 'error');
              return;
            }
            saveMutation.mutate();
          }}
        >
          {rows.map((row, index) => (
            // Mỗi chỉ số là một khối 2 hàng có nhãn rõ ràng: trước đây 7 ô dồn trên 1 hàng
            // trong khung hẹp nên chữ gợi ý bị cắt ("Gi", "Đơn", "Cậ", "Cờ: tự...").
            <fieldset
              key={index}
              className="grid grid-cols-2 gap-x-2 gap-y-2 rounded-lg border border-border bg-surface-muted/30 p-3 sm:grid-cols-4"
            >
              <legend className="sr-only">Chỉ số {index + 1}</legend>
              <div className="col-span-2">
                <Input
                  label="Chỉ số"
                  placeholder="VD: WBC, RBC, ALT"
                  value={row.parameter}
                  onChange={(e) => updateRow(setRows, index, { parameter: e.target.value })}
                />
              </div>
              <Input
                type="number"
                step="any"
                label="Giá trị"
                placeholder="VD: 11.4"
                value={row.value}
                onChange={(e) => updateRow(setRows, index, { value: e.target.value })}
              />
              <Input
                label="Đơn vị"
                placeholder="VD: 10^9/L"
                value={row.unit}
                onChange={(e) => updateRow(setRows, index, { unit: e.target.value })}
              />
              <Input
                type="number"
                step="any"
                label="Cận dưới"
                placeholder="Tối thiểu"
                value={row.referenceMin}
                onChange={(e) => updateRow(setRows, index, { referenceMin: e.target.value })}
              />
              <Input
                type="number"
                step="any"
                label="Cận trên"
                placeholder="Tối đa"
                value={row.referenceMax}
                onChange={(e) => updateRow(setRows, index, { referenceMax: e.target.value })}
              />
              <Select
                label="Đánh giá"
                value={row.flag}
                onChange={(value) => updateRow(setRows, index, { flag: value })}
                options={[
                  { value: '', label: 'Tự tính theo cận' },
                  ...Object.values(LabResultFlag).map((flag) => ({
                    value: flag,
                    label: LAB_RESULT_FLAG_LABEL_VI[flag],
                  })),
                ]}
              />
              <div className="flex items-end justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:bg-danger/10"
                  aria-label={`Xóa chỉ số ${index + 1}`}
                  onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                >
                  Xóa
                </Button>
              </div>
            </fieldset>
          ))}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-fit"
            onClick={() => setRows((prev) => [...prev, { ...EMPTY_RESULT_LINE }])}
          >
            + Thêm chỉ số
          </Button>

          <Textarea
            label="Kết quả dạng chữ / diễn giải (tùy chọn)"
            value={resultText}
            onChange={(e) => setResultText(e.target.value)}
            rows={2}
          />

          <div className="flex gap-2">
            <Button type="submit" loading={saveMutation.isPending} disabled={!canSave}>
              Lưu kết quả
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              Hủy
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

interface LabResultLine {
  parameter: string;
  value: string;
  unit: string;
  referenceMin: string;
  referenceMax: string;
  
  flag: string;
}

const EMPTY_RESULT_LINE: LabResultLine = {
  parameter: '',
  value: '',
  unit: '',
  referenceMin: '',
  referenceMax: '',
  flag: '',
};

function updateRow(
  setRows: Dispatch<SetStateAction<LabResultLine[]>>,
  index: number,
  patch: Partial<LabResultLine>,
) {
  setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
}
