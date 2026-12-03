import { ChangeEvent, FormEvent, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { catalogApi } from '@/api/catalog.api';
import { customersApi } from '@/api/customers.api';
import { doctorsApi } from '@/api/doctors.api';
import { filesApi } from '@/api/files.api';
import { speciesApi } from '@/api/pets.api';
import { queueApi, WalkInPayload } from '@/api/queue.api';
import {
  Alert,
  Badge,
  Button,
  CheckboxGroup,
  Icon,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components/basic';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { maskDeletedPhone } from '@/utils/format';
import {
  CommonSymptom,
  COMMON_SYMPTOM_LABEL_VI,
  Gender,
  PriorityColor,
  PRIORITY_COLOR_LABEL_VI,
} from '@/types/models';
import { getErrorMessage } from '@/utils/errors';
import { GENDER_LABEL_VI } from '@/utils/display';
import { formatTime } from '@/utils/format';
import {
  displayPetName,
  normalizePetName,
  PET_NAME_MAX_LENGTH,
  validatePetName,
} from '@/utils/pet-name';

interface WalkInFormState {
  phone: string;
  ownerFullName: string;
  ownerEmail: string;
  ownerAddress: string;
  petId: string;
  petName: string;
  speciesId: string;
  breedId: string;
  gender: Gender;
  serviceId: string;
  doctorId: string;
  priorityColor: string;
  commonSymptoms: CommonSymptom[];
  reason: string;
  photoUrls: string[];
  videoUrls: string[];
}

function createEmptyWalkIn(): WalkInFormState {
  return {
    phone: '',
    ownerFullName: '',
    ownerEmail: '',
    ownerAddress: '',
    petId: '',
    petName: '',
    speciesId: '',
    breedId: '',
    gender: Gender.MALE,
    serviceId: '',
    doctorId: '',
    priorityColor: '',
    commonSymptoms: [],
    reason: '',
    photoUrls: [],
    videoUrls: [],
  };
}

export function WalkInModal({
  open,
  branchId,
  onClose,
  onDone,
}: {
  open: boolean;
  branchId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<WalkInFormState>(createEmptyWalkIn);
  const [uploading, setUploading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const debouncedPhone = useDebouncedValue(form.phone.trim(), 400);
  const normalizedPhoneDigits = debouncedPhone.replace(/\D/g, '');
  const canLookupPhone = open && normalizedPhoneDigits.length >= 9;

  const servicesQuery = useQuery({
    queryKey: ['services', 'walk-in'],
    queryFn: () => catalogApi.services({ limit: 100 }),
    enabled: open,
  });
  const doctorsQuery = useQuery({
    queryKey: ['doctors-public', branchId],
    queryFn: () => doctorsApi.listPublic(branchId),
    enabled: open && Boolean(branchId),
  });
  const speciesQuery = useQuery({
    queryKey: ['species'],
    queryFn: () => speciesApi.list(),
    enabled: open,
  });
  const breedsQuery = useQuery({
    queryKey: ['breeds', form.speciesId],
    queryFn: () => speciesApi.breedsFor(form.speciesId),
    enabled: open && Boolean(form.speciesId),
  });

  const customerLookupQuery = useQuery({
    queryKey: ['walk-in-customer-lookup', debouncedPhone],
    queryFn: () => customersApi.lookupByPhone(debouncedPhone),
    enabled: canLookupPhone,
    retry: false,
  });

  const foundCustomer =
    canLookupPhone && customerLookupQuery.data?.found ? customerLookupQuery.data.customer : null;
  const existingPets =
    canLookupPhone && customerLookupQuery.data?.found ? (customerLookupQuery.data.pets ?? []) : [];
  const isNewCustomer =
    canLookupPhone &&
    customerLookupQuery.isSuccess &&
    Boolean(customerLookupQuery.data) &&
    !customerLookupQuery.data.found;
  const isInactiveCustomer = Boolean(
    foundCustomer &&
      (foundCustomer.isActive === false ||
        (foundCustomer as { active?: boolean }).active === false),
  );

  const petNameValidationError = !form.petId ? validatePetName(form.petName) : null;
  const shownPetNameError =
    !form.petId && (submitted || form.petName.length > 0) ? (petNameValidationError ?? undefined) : undefined;

  const walkInMutation = useMutation({
    mutationFn: () => {
      const payload: WalkInPayload = {
        branchId,
        serviceId: form.serviceId,
        doctorId: form.doctorId || undefined,
        phone: form.phone.trim(),
        priorityColor: (form.priorityColor || undefined) as PriorityColor | undefined,
        commonSymptoms: form.commonSymptoms.length > 0 ? form.commonSymptoms : undefined,
        reason: form.reason.trim() || undefined,
        photoUrls: form.photoUrls.length > 0 ? form.photoUrls : undefined,
        videoUrls: form.videoUrls.length > 0 ? form.videoUrls : undefined,
      };
      if (form.petId) {
        payload.petId = form.petId;
      } else {
        payload.ownerFullName = (foundCustomer?.fullName ?? form.ownerFullName).trim();
        if (!foundCustomer) {
          if (form.ownerEmail.trim()) payload.ownerEmail = form.ownerEmail.trim();
          if (form.ownerAddress.trim()) payload.ownerAddress = form.ownerAddress.trim();
        }
        payload.newPet = {
          name: normalizePetName(form.petName),
          speciesId: form.speciesId || undefined,
          breedId: form.breedId,
          gender: form.gender,
        };
      }
      return queueApi.walkIn(payload);
    },
    onSuccess: (entry) => {
      const scheduled = entry.doctor && entry.appointment;
      toast.show(
        scheduled
          ? `Số thứ tự ${entry.ticketNumber} — đã xếp bác sĩ ${entry.doctor!.fullName} lúc ${formatTime(
              entry.appointment!.startAt,
            )}.`
          : `Số thứ tự ${entry.ticketNumber} — hiện không còn bác sĩ trống, khách được đưa vào hàng chờ.`,
        scheduled ? 'success' : 'info',
      );
      setForm(createEmptyWalkIn());
      setSubmitted(false);
      onDone();
      onClose();
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!form.petId && petNameValidationError) {
      toast.show(petNameValidationError, 'error');
      return;
    }
    walkInMutation.mutate();
  }

  async function onPhotosSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    setUploading(true);
    try {
      const uploaded = await Promise.all(
        files.map((file) =>
          filesApi
            .upload('symptom-photos', file)
            .then((res) => res.url)
            .catch(() => null),
        ),
      );
      const urls = uploaded.filter((url): url is string => !!url);
      if (urls.length < files.length) {
        toast.show('Một số ảnh tải lên không thành công.', 'error');
      }
      setForm((prev) => ({ ...prev, photoUrls: [...prev.photoUrls, ...urls].slice(0, 5) }));
    } finally {
      setUploading(false);
    }
  }

  async function onVideosSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(
      0,
      Math.max(0, 2 - form.videoUrls.length),
    );
    event.target.value = '';
    if (files.length === 0) return;

    setUploading(true);
    try {
      const uploaded = await Promise.all(
        files.map((file) =>
          filesApi
            .upload('symptom-videos', file)
            .then((res) => res.url)
            .catch(() => null),
        ),
      );
      const urls = uploaded.filter((url): url is string => !!url);
      if (urls.length < files.length) toast.show('Một số video tải lên không thành công.', 'error');
      setForm((prev) => ({ ...prev, videoUrls: [...prev.videoUrls, ...urls].slice(0, 2) }));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tạo lượt khám không đặt lịch"
      className="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form="walk-in-form" loading={walkInMutation.isPending}>
            Đưa vào hàng chờ
          </Button>
        </>
      }
    >
      <form id="walk-in-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <Input
            label="Số điện thoại chủ nuôi"
            type="tel"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value, petId: '' })}
            hint="Nhập số điện thoại để tự động tra cứu hồ sơ khách hàng và thú cưng."
          />
          {canLookupPhone && customerLookupQuery.isFetching && (
            <p className="mt-1.5 text-xs text-muted" aria-live="polite">
              Đang tra cứu hồ sơ khách hàng...
            </p>
          )}
          {canLookupPhone && customerLookupQuery.isError && (
            <p className="mt-1.5 text-xs text-warning" aria-live="polite">
              Chưa tra cứu được hồ sơ — bạn vẫn có thể nhập thông tin khách hàng bên dưới.
            </p>
          )}
        </div>

        {foundCustomer && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon name="user" className="h-4 w-4 shrink-0 text-primary" />
                <span className="font-semibold text-foreground">{foundCustomer.fullName}</span>
                <Badge variant="success">Khách hàng cũ</Badge>
              </div>
              <span className="text-xs text-muted">{existingPets.length} thú cưng</span>
            </div>
            <dl className="mt-2 grid gap-1 text-xs text-muted sm:grid-cols-2">
              <div>
                <dt className="inline font-medium text-foreground">SĐT: </dt>
                <dd className="inline tabular-nums">{maskDeletedPhone(foundCustomer.phone)}</dd>
              </div>
              {foundCustomer.email && (
                <div>
                  <dt className="inline font-medium text-foreground">Email: </dt>
                  <dd className="inline break-all">{foundCustomer.email}</dd>
                </div>
              )}
              {foundCustomer.address && (
                <div className="sm:col-span-2">
                  <dt className="inline font-medium text-foreground">Địa chỉ: </dt>
                  <dd className="inline">{foundCustomer.address}</dd>
                </div>
              )}
            </dl>
            {isInactiveCustomer && (
              <Alert tone="warning" className="mt-2.5">
                Tài khoản khách hàng này đang ở trạng thái tạm ngưng hoạt động. Vui lòng xác nhận lại
                với quản lý nếu cần kích hoạt lại.
              </Alert>
            )}
          </div>
        )}

        {isNewCustomer && (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/60 px-3 py-2 text-xs text-muted">
            <Badge variant="info">Khách hàng mới</Badge>
            <span>Số điện thoại chưa có hồ sơ — hệ thống sẽ tạo mới khách hàng khi tiếp nhận.</span>
          </div>
        )}

        {foundCustomer && existingPets.length > 0 && (
          <Select
            label="Chọn thú cưng đã có hồ sơ"
            value={form.petId}
            onChange={(value) => setForm({ ...form, petId: value })}
            options={[
              { value: '', label: '— Thêm thú cưng mới cho khách hàng này —' },
              ...existingPets.map((pet) => ({
                value: pet.id,
                label: `${displayPetName(pet.name)}${pet.breed ? ` (${pet.breed.breedName})` : ''}`,
              })),
            ]}
          />
        )}

        {!form.petId && (
          <div className="flex flex-col gap-4 rounded-lg border border-border p-3.5">
            <p className="text-sm font-medium text-foreground">
              {foundCustomer ? 'Thêm thú cưng mới cho khách hàng' : 'Thông tin khách hàng & thú cưng mới'}
            </p>
            {!foundCustomer && (
              <>
                <Input
                  label="Họ tên chủ nuôi *"
                  required
                  value={form.ownerFullName}
                  onChange={(e) => setForm({ ...form, ownerFullName: e.target.value })}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Email (tùy chọn)"
                    type="email"
                    value={form.ownerEmail}
                    onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                    placeholder="khachhang@example.com"
                  />
                  <Input
                    label="Địa chỉ (tùy chọn)"
                    value={form.ownerAddress}
                    onChange={(e) => setForm({ ...form, ownerAddress: e.target.value })}
                    placeholder="Số nhà, đường, quận/huyện..."
                  />
                </div>
              </>
            )}
            <Input
              label="Tên thú cưng *"
              required
              maxLength={PET_NAME_MAX_LENGTH}
              value={form.petName}
              error={shownPetNameError}
              onChange={(e) => setForm({ ...form, petName: e.target.value })}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                label="Loài"
                value={form.speciesId}
                onChange={(value) => setForm({ ...form, speciesId: value, breedId: '' })}
                options={(speciesQuery.data ?? []).map((s) => ({
                  value: s.id,
                  label: s.speciesName,
                }))}
                placeholder="— Chọn loài —"
                error={speciesQuery.isError ? 'Không tải được danh mục loài.' : undefined}
              />
              <Select
                label="Giống"
                value={form.breedId}
                onChange={(value) => setForm({ ...form, breedId: value })}
                options={(breedsQuery.data ?? []).map((b) => ({
                  value: b.id,
                  label: b.breedName,
                }))}
                placeholder="— Chọn giống —"
                disabled={!form.speciesId}
                error={breedsQuery.isError ? 'Không tải được danh mục giống.' : undefined}
              />
              <Select
                label="Giới tính"
                value={form.gender}
                onChange={(value) => setForm({ ...form, gender: value as Gender })}
                options={Object.values(Gender).map((g) => ({
                  value: g,
                  label: GENDER_LABEL_VI[g],
                }))}
              />
            </div>
          </div>
        )}

        <Select
          label="Dịch vụ"
          value={form.serviceId}
          onChange={(value) => setForm({ ...form, serviceId: value })}
          options={(servicesQuery.data?.data ?? [])
            .filter((s) => s.active)
            .map((s) => ({
              value: s.id,
              label: `${s.item.itemName} (${s.durationMinutes} phút)`,
            }))}
          placeholder="— Chọn dịch vụ —"
          required

          error={servicesQuery.isError ? 'Không tải được danh mục dịch vụ.' : undefined}
        />

        <Select
          label="Bác sĩ (tùy chọn)"
          value={form.doctorId}
          onChange={(value) => setForm({ ...form, doctorId: value })}
          options={[
            { value: '', label: 'Tự động — hệ thống chọn bác sĩ trống sớm nhất' },
            ...(doctorsQuery.data ?? []).map((d) => ({ value: d.id, label: d.fullName })),
          ]}
          hint="Để tự động: hệ thống xếp luôn khung giờ trống sớm nhất của cả chi nhánh; hết chỗ thì khách mới vào hàng chờ."
          error={doctorsQuery.isError ? 'Không tải được danh sách bác sĩ.' : undefined}
        />

        <Select
          label="Mức ưu tiên"
          value={form.priorityColor}
          onChange={(value) => setForm({ ...form, priorityColor: value })}
          options={[
            { value: '', label: 'Chưa phân loại' },
            ...Object.values(PriorityColor).map((color) => ({
              value: color,
              label: PRIORITY_COLOR_LABEL_VI[color],
            })),
          ]}
          hint="Chọn “Đỏ — Cấp cứu” khi hết chỗ: hệ thống sẽ dời một ca nhẹ hơn để lấy khung giờ."
        />

        {}
        <CheckboxGroup
          label="Triệu chứng thường gặp"
          value={form.commonSymptoms}
          onChange={(value) => setForm({ ...form, commonSymptoms: value as CommonSymptom[] })}
          options={Object.values(CommonSymptom).map((symptom) => ({
            value: symptom,
            label: COMMON_SYMPTOM_LABEL_VI[symptom],
          }))}
          className="sm:grid sm:grid-cols-2 sm:gap-x-4"
        />

        <Textarea
          label="Lý do khám / triệu chứng"
          rows={3}
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
          placeholder="Mô tả thêm về tình trạng của thú cưng..."
        />

        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            Hình ảnh đính kèm (tối đa 5)
          </label>
          <input
            type="file"
            multiple
            accept="image/*"
            disabled={uploading}
            onChange={onPhotosSelected}
            className="text-sm text-muted"
          />
          {uploading && <p className="mt-1 text-xs text-muted">Đang tải ảnh lên...</p>}
          {form.photoUrls.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {form.photoUrls.map((url) => (
                <div key={url} className="relative">
                  <img
                    src={url}
                    alt=""
                    className="h-16 w-16 rounded border border-border object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        photoUrls: prev.photoUrls.filter((u) => u !== url),
                      }))
                    }
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-xs text-white"
                    aria-label="Xóa ảnh"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            Video triệu chứng (tối đa 2 video, mỗi video 100 MB)
          </label>
          <input
            type="file"
            multiple
            accept="video/mp4,video/webm,video/quicktime"
            disabled={uploading || form.videoUrls.length >= 2}
            onChange={onVideosSelected}
            className="text-sm text-muted"
          />
          {form.videoUrls.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {form.videoUrls.map((url, index) => (
                <li
                  key={url}
                  className="flex items-center justify-between rounded bg-surface-muted px-3 py-2"
                >
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    Video {index + 1}
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        videoUrls: prev.videoUrls.filter((item) => item !== url),
                      }))
                    }
                    className="text-destructive"
                  >
                    Xóa
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>
    </Modal>
  );
}
