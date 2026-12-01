import { ChangeEvent, useEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { branchesApi } from '@/api/branches.api';
import { doctorsApi, usersApi } from '@/api/doctors.api';
import { petsApi, speciesApi } from '@/api/pets.api';
import { catalogApi } from '@/api/catalog.api';
import { filesApi } from '@/api/files.api';
import { appointmentsApi, CreateBookingPayload } from '@/api/appointments.api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { CommonSymptom, Role, SlotStatus } from '@/types/enums';
import { Appointment } from '@/types/models';
import { SepayQrTicket } from '@/api/billing.api';
import { useToast } from '@/components/basic';
import { getErrorMessage, isConflictError } from '@/utils/errors';
import { addVnDays, addVnWeeks, parseVnDateKey, todayLocalIso } from '@/utils/format';
import { normalizePetName, validatePetName } from '@/utils/pet-name';
import { clearBookingDraft, loadBookingDraft, saveBookingDraft } from './draft';
import {
  BookingHandoffState,
  createEmptyNewPet,
  LookupState,
  NewPetFormState,
  PetMode,
  PhotoItem,
  SelectedSlot,
  Step,
} from './types';
import { resolveOwnedPetId } from './handoff';

export function useBookingForm() {
  const { user } = useAuth();
  const location = useLocation();
  const navigationType = useNavigationType();
  const queryClient = useQueryClient();
  const toast = useToast();
  const isOwner = user?.role === Role.PET_OWNER;
  const handoff = (location.state as BookingHandoffState | null) ?? {};

  const [initialState] = useState(() => {
    const shouldRestore = Boolean(handoff.restoreDraft) || navigationType === 'POP';
    const draft = shouldRestore ? loadBookingDraft() : null;
    const initialBranchId = handoff.branchId ?? draft?.branchId ?? '';
    const branchChanged = Boolean(
      handoff.branchId && draft?.branchId && handoff.branchId !== draft.branchId,
    );
    const initialDoctorId =
      handoff.doctorId !== undefined
        ? handoff.doctorId
        : branchChanged
          ? null
          : (draft?.doctorId ?? null);
    const doctorChanged = Boolean(
      handoff.doctorId !== undefined && draft?.doctorId && handoff.doctorId !== draft.doctorId,
    );
    const initialServiceId = handoff.serviceId ?? draft?.serviceId ?? '';
    const initialSelectedSlot =
      branchChanged || doctorChanged ? null : (draft?.selectedSlot ?? null);
    const initialStep: Step = (() => {
      if (!draft) return 1;
      if (branchChanged) return initialServiceId ? 3 : 2;
      if (doctorChanged) return initialBranchId && initialServiceId ? 3 : 1;
      return draft.step;
    })();
    return {
      draft,
      shouldRestore,
      step: initialStep,
      branchId: initialBranchId,
      doctorId: initialDoctorId,
      serviceId: initialServiceId,
      selectedSlot: initialSelectedSlot,
    };
  });

  useEffect(() => {
    if (!initialState.shouldRestore) {
      clearBookingDraft();
    }
  }, [initialState.shouldRestore]);

  const [step, setStep] = useState<Step>(initialState.step);

  const [branchId, setBranchId] = useState(initialState.branchId);

  const [doctorId, setDoctorId] = useState<string | null>(initialState.doctorId);
  const [serviceId, setServiceId] = useState(initialState.serviceId);

  const [weekOf, setWeekOf] = useState(
    () => initialState.draft?.weekOf || addVnDays(todayLocalIso(), 1),
  );
  const [autoAdvanced, setAutoAdvanced] = useState(Boolean(initialState.draft?.weekOf));
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(initialState.selectedSlot);

  const [phone, setPhone] = useState(initialState.draft?.phone || user?.phone || '');
  const [ownerFullName, setOwnerFullName] = useState(initialState.draft?.ownerFullName ?? '');
  const [email, setEmail] = useState(initialState.draft?.email ?? '');
  const [lookupState, setLookupState] = useState<LookupState>('idle');
  const [petMode, setPetMode] = useState<PetMode>(initialState.draft?.petMode ?? 'existing');
  const [petId, setPetId] = useState(handoff.petId ?? initialState.draft?.petId ?? '');
  const [newPet, setNewPet] = useState<NewPetFormState>(
    () => initialState.draft?.newPet ?? createEmptyNewPet(),
  );

  const [nameLocked, setNameLocked] = useState(true);

  const [commonSymptoms, setCommonSymptoms] = useState<CommonSymptom[]>(
    () => initialState.draft?.commonSymptoms ?? [],
  );
  const [otherSymptoms, setOtherSymptoms] = useState(initialState.draft?.otherSymptoms ?? '');
  const [photoItems, setPhotoItems] = useState<PhotoItem[]>(
    () => initialState.draft?.photoItems ?? [],
  );
  const [videoItems, setVideoItems] = useState<PhotoItem[]>(
    () => initialState.draft?.videoItems ?? [],
  );

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [bookingResult, setBookingResult] = useState<Appointment | null>(null);
  const [paymentOption, setPaymentOption] = useState<'AT_CLINIC' | 'SEPAY_QR'>(
    initialState.draft?.paymentOption ?? 'AT_CLINIC',
  );
  const [paymentTicket, setPaymentTicket] = useState<SepayQrTicket | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const { data: branches, isLoading: branchesLoading } = useQuery({
    queryKey: ['branches'],
    queryFn: branchesApi.list,
  });

  const { data: doctors, isLoading: doctorsLoading } = useQuery({
    queryKey: ['doctors', 'public', branchId],
    queryFn: () => doctorsApi.listPublic(branchId),
    enabled: !!branchId,
  });

  const { data: servicesResult, isLoading: servicesLoading } = useQuery({
    queryKey: ['catalog', 'services'],
    queryFn: () => catalogApi.services({ limit: 100 }),
  });
  const services = (servicesResult?.data ?? []).filter((s) => s.active && s.item.active);

  const calendarQueryKey = ['calendar', 'public', branchId, doctorId, weekOf];
  const {
    data: calendarDays,
    isLoading: calendarLoading,
    isError: calendarError,
  } = useQuery({
    queryKey: calendarQueryKey,
    queryFn: () => appointmentsApi.publicCalendar(branchId, doctorId || undefined, weekOf),
    enabled: !!branchId && doctorId !== null,
  });

  const { data: myPets } = useQuery({
    queryKey: ['pets', 'mine'],
    queryFn: petsApi.mine,
    enabled: isOwner,
  });

  const { data: me } = useQuery({
    queryKey: ['users', 'me'],
    queryFn: usersApi.me,
    enabled: isOwner,
  });

  const { data: speciesList } = useQuery({ queryKey: ['species'], queryFn: speciesApi.list });
  const { data: breeds } = useQuery({
    queryKey: ['breeds', newPet.speciesId],
    queryFn: () => speciesApi.breedsFor(newPet.speciesId),
    enabled: !!newPet.speciesId,
  });

  // Đổi loài thì giống bị xoá; chọn sẵn "giống khác / không rõ" (nếu danh mục có) để khách
  // không bấm "Tiếp theo" với ô giống trống mà không biết. Chỉ chạy khi danh sách giống đổi.
  useEffect(() => {
    if (!breeds?.length) return;
    const generic = breeds.find((b) => /kh[aá]c|kh[oô]ng r[oõ]|lai|mix/i.test(b.breedName));
    if (generic) setNewPet((prev) => (prev.breedId ? prev : { ...prev, breedId: generic.id }));
  }, [breeds]);

  useEffect(() => {
    if (!me) return;
    setOwnerFullName((prev) => prev || me.fullName);
    setEmail((prev) => prev || me.email || '');
    setLookupState('found');
  }, [me]);

  useEffect(() => {
    if (!isOwner || !myPets) return;

    // Route state is controlled by the browser and must not be trusted. Keep the
    // handoff only when the pet really belongs to the signed-in owner.
    const safePetId = resolveOwnedPetId(
      petId,
      myPets.map((pet) => pet.id),
    );
    if (safePetId !== petId) setPetId(safePetId);
  }, [isOwner, myPets, petId]);

  const debouncedPhone = useDebouncedValue(phone.trim(), 500);
  useEffect(() => {
    if (isOwner) return;

    if (debouncedPhone.replace(/\D/g, '').length < 10) {
      setLookupState('idle');
      return;
    }

    let cancelled = false;
    setLookupState('loading');
    appointmentsApi
      .ownerLookup(debouncedPhone)
      .then((result) => {
        if (cancelled) return;
        if (result.found) {
          setLookupState('found');
        } else {
          setLookupState('new');
        }
      })
      .catch(() => {
        if (!cancelled) setLookupState('new');
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedPhone, isOwner]);

  useEffect(() => {
    if (autoAdvanced || !calendarDays || calendarDays.length === 0) return;
    const hasFreeSlot = calendarDays.some((day) =>
      day.slots.some((slot) => slot.status === SlotStatus.FREE),
    );
    if (hasFreeSlot) return;

    setAutoAdvanced(true);
    setWeekOf(addVnWeeks(weekOf, 1));
  }, [autoAdvanced, calendarDays, weekOf]);

  const selectedBranch = branches?.find((b) => b.id === branchId);
  const selectedDoctor = doctors?.find((d) => d.id === doctorId);
  const selectedService = services.find((s) => s.id === serviceId);
  const hasExistingPets = isOwner && (myPets?.length ?? 0) > 0;
  const effectivePetMode: PetMode = hasExistingPets ? petMode : 'new';
  const selectedExistingPet = myPets?.find((p) => p.id === petId);
  const nameIsReadOnly = isOwner && lookupState === 'found' && nameLocked;
  const serviceDuration = selectedService?.durationMinutes ?? 30;

  const todayVn = todayLocalIso();
  const earliestBookable = parseVnDateKey(addVnDays(todayVn, 1));
  const canGoPrevWeek = addVnWeeks(weekOf, -1) >= todayVn;

  // Chặn số liệu vô lý trước khi gửi (backend cũng kiểm lại).
  const petNameValidationError = validatePetName(newPet.name);
  const newPetErrors: { name?: string; weight?: string; birthDate?: string } = {};
  if (newPet.name.length > 0 && petNameValidationError) {
    newPetErrors.name = petNameValidationError;
  }
  if (newPet.weight !== '' && !(Number(newPet.weight) > 0)) {
    newPetErrors.weight = 'Cân nặng phải lớn hơn 0';
  }
  if (newPet.birthDate && newPet.birthDate > todayVn) {
    newPetErrors.birthDate = 'Ngày sinh không được sau hôm nay';
  }

  // Lỗi bước 5 chỉ hiện sau khi khách bấm "Tiếp theo" mà còn thiếu - không đỏ ngay từ đầu.
  const [showStep5Errors, setShowStep5Errors] = useState(false);
  const step5Errors: Partial<Record<'phone' | 'fullName' | 'petName' | 'breed' | 'pet', string>> =
    {};
  if (showStep5Errors) {
    if (!phone.trim()) {
      step5Errors.phone = 'Vui lòng nhập số điện thoại';
    } else if (!/^0\d{9}$/.test(phone.trim())) {
      step5Errors.phone = 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0';
    }
    if (!ownerFullName.trim()) step5Errors.fullName = 'Vui lòng nhập họ tên';
    if (effectivePetMode === 'existing') {
      if (!selectedExistingPet) step5Errors.pet = 'Vui lòng chọn một bé';
    } else {
      if (petNameValidationError) step5Errors.petName = petNameValidationError;
      if (!newPet.breedId) {
        step5Errors.breed = newPet.speciesId
          ? 'Vui lòng chọn giống'
          : 'Vui lòng chọn loài rồi chọn giống';
      }
    }
  }

  const canProceed = (() => {
    switch (step) {
      case 1:
        return !!branchId;
      case 2:
        return !!serviceId;
      case 3:
        return doctorId !== null;
      case 4:
        return !!selectedSlot;
      case 5:
        if (!phone.trim() || !ownerFullName.trim()) return false;
        if (effectivePetMode === 'existing') return !!selectedExistingPet;
        return (
          !petNameValidationError &&
          !!newPet.breedId &&
          !newPetErrors.weight &&
          !newPetErrors.birthDate
        );
      case 6:
        return ![...photoItems, ...videoItems].some((item) => item.status === 'uploading');
      default:
        return true;
    }
  })();

  /** "Tiếp theo": bước 5 còn thiếu thì tô đỏ và đưa con trỏ tới ô đầu tiên còn thiếu. */
  function goNext() {
    if (canProceed) {
      setShowStep5Errors(false);
      setStep((step + 1) as Step);
      return;
    }
    if (step !== 5) return;
    setShowStep5Errors(true);
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>(
        '[data-booking-step="5"] [aria-invalid="true"], [data-booking-step="5"] [role="alert"]',
      );
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      first?.focus({ preventScroll: true });
    });
  }

  function selectBranch(id: string) {
    setBranchId(id);
    setDoctorId(null);
    setSelectedSlot(null);
  }

  function selectDoctor(id: string | null) {
    setDoctorId(id);
    setSelectedSlot(null);
  }

  function selectService(id: string) {
    setServiceId(id);

    setSelectedSlot(null);
  }

  function updateNewPet(patch: Partial<NewPetFormState>) {
    setNewPet((prev) => ({ ...prev, ...patch }));
  }

  function changePhone(value: string) {
    setPhone(value);
    setNameLocked(true);
  }

  function toggleSymptom(symptom: CommonSymptom) {
    setCommonSymptoms((prev) =>
      prev.includes(symptom) ? prev.filter((s) => s !== symptom) : [...prev, symptom],
    );
  }

  function onFilesSelected(e: ChangeEvent<HTMLInputElement>) {
    const raw = Array.from(e.target.files ?? []);
    e.target.value = '';
    const valid = raw.filter((file) => file.type.startsWith('image/'));
    if (valid.length < raw.length) {
      toast.show('Chỉ hỗ trợ tệp hình ảnh hợp lệ (PNG, JPG, WebP...).', 'error');
    }
    const remaining = Math.max(0, 5 - photoItems.length);
    if (valid.length > remaining) {
      toast.show('Tối đa 5 ảnh đính kèm — các ảnh vượt quá đã được bỏ qua.', 'info');
    }
    const files = valid.slice(0, remaining);
    files.forEach((file) => {
      const id = crypto.randomUUID();
      setPhotoItems((prev) => [...prev, { id, name: file.name, status: 'uploading' }]);
      filesApi
        .upload('symptom-photos', file)
        .then((res) => {
          setPhotoItems((prev) =>
            prev.map((p) => (p.id === id ? { ...p, status: 'done', url: res.url } : p)),
          );
        })
        .catch(() => {
          setPhotoItems((prev) => prev.map((p) => (p.id === id ? { ...p, status: 'error' } : p)));
        });
    });
  }

  function removePhoto(id: string) {
    setPhotoItems((prev) => prev.filter((p) => p.id !== id));
  }

  function onVideosSelected(e: ChangeEvent<HTMLInputElement>) {
    const raw = Array.from(e.target.files ?? []);
    e.target.value = '';
    const valid = raw.filter((file) => file.type.startsWith('video/'));
    if (valid.length < raw.length) {
      toast.show('Chỉ hỗ trợ tệp video hợp lệ (MP4, WebM, MOV).', 'error');
    }
    const remaining = Math.max(0, 2 - videoItems.length);
    if (valid.length > remaining) {
      toast.show('Tối đa 2 video đính kèm — các video vượt quá đã được bỏ qua.', 'info');
    }
    const files = valid.slice(0, remaining);
    files.forEach((file) => {
      const id = crypto.randomUUID();
      setVideoItems((prev) => [...prev, { id, name: file.name, status: 'uploading' }]);
      filesApi
        .upload('symptom-videos', file)
        .then((res) => {
          setVideoItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, status: 'done', url: res.url } : item)),
          );
        })
        .catch(() => {
          setVideoItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, status: 'error' } : item)),
          );
        });
    });
  }

  function removeVideo(id: string) {
    setVideoItems((prev) => prev.filter((item) => item.id !== id));
  }

  function goToWeek(direction: 'prev' | 'next') {
    setAutoAdvanced(true);
    setWeekOf(addVnWeeks(weekOf, direction === 'prev' ? -1 : 1));
  }

  const bookingMutation = useMutation({
    mutationFn: (payload: CreateBookingPayload) => appointmentsApi.createPublicBooking(payload),
  });

  const checkoutMutation = useMutation({
    mutationFn: ({
      appointmentId,
      checkoutPhone,
    }: {
      appointmentId: string;
      checkoutPhone: string;
    }) => appointmentsApi.createPublicCheckout(appointmentId, checkoutPhone),
    onSuccess: (ticket) => {
      setPaymentTicket(ticket);
      setPaymentError(null);
    },
    onError: (error) => {
      setPaymentError(
        getErrorMessage(
          error,
          'Lịch hẹn đã được tạo nhưng chưa thể mở thanh toán. Vui lòng thử lại.',
        ),
      );
    },
  });

  function startCheckout(appointment: Appointment) {
    setPaymentError(null);
    checkoutMutation.mutate({ appointmentId: appointment.id, checkoutPhone: phone.trim() });
  }

  function submit() {
    if (!selectedSlot || !branchId || doctorId === null || !serviceId) return;
    setSubmitError(null);

    const payload: CreateBookingPayload = {
      phone: phone.trim(),
      ownerFullName: ownerFullName.trim(),
      email: email.trim() || undefined,
      branchId,

      doctorId: doctorId || undefined,
      serviceId,
      startAt: selectedSlot.startAt,
      commonSymptoms: commonSymptoms.length > 0 ? commonSymptoms : undefined,
      otherSymptoms: otherSymptoms.trim() || undefined,
      photoUrls: photoItems.filter((p) => p.status === 'done' && p.url).map((p) => p.url as string),
      videoUrls: videoItems
        .filter((item) => item.status === 'done' && item.url)
        .map((item) => item.url as string),
    };

    if (effectivePetMode === 'existing') {
      if (!selectedExistingPet) return;
      payload.petId = selectedExistingPet.id;
    } else {
      payload.newPet = {
        name: normalizePetName(newPet.name),
        speciesId: newPet.speciesId || undefined,
        breedId: newPet.breedId,
        gender: newPet.gender,
        weight: newPet.weight ? Number(newPet.weight) : undefined,
        birthDate: newPet.birthDate || undefined,
      };
    }

    bookingMutation.mutate(payload, {
      onSuccess: (appointment) => {
        clearBookingDraft();
        setBookingResult(appointment);
        if (paymentOption === 'SEPAY_QR') startCheckout(appointment);
      },
      onError: (error) => {
        setSubmitError(getErrorMessage(error, 'Đặt lịch thất bại. Vui lòng thử lại.'));
        if (isConflictError(error)) {
          void queryClient.invalidateQueries({ queryKey: calendarQueryKey });
          setSelectedSlot(null);
          setStep(4);
        }
      },
    });
  }

  function saveDraft() {
    saveBookingDraft({
      step,
      branchId,
      serviceId,
      doctorId,
      weekOf,
      selectedSlot,
      phone,
      ownerFullName,
      email,
      petMode,
      petId,
      newPet,
      commonSymptoms,
      otherSymptoms,
      photoItems,
      videoItems,
      paymentOption,
    });
  }

  return {
    user,
    step,
    setStep,
    saveDraft,
    canProceed,
    goNext,
    step5Errors,

    branch: {
      id: branchId,
      list: branches,
      isLoading: branchesLoading,
      selected: selectedBranch,
      select: selectBranch,
    },
    service: {
      id: serviceId,
      list: services,
      isLoading: servicesLoading,
      selected: selectedService,
      select: selectService,
      duration: serviceDuration,
    },
    doctor: {
      id: doctorId,
      list: doctors,
      isLoading: doctorsLoading,
      selected: selectedDoctor,
      select: selectDoctor,
    },
    schedule: {
      days: calendarDays,
      isLoading: calendarLoading,
      isError: calendarError,
      selectedSlot,
      setSelectedSlot,
      goToWeek,
      canGoPrevWeek,
      earliestBookable,
    },
    owner: {
      phone,
      changePhone,
      fullName: ownerFullName,
      setFullName: setOwnerFullName,
      email,
      setEmail,
      lookupState,
      nameIsReadOnly,
      unlockName: () => setNameLocked(false),
      isLoggedIn: isOwner,
    },
    pet: {
      mode: effectivePetMode,
      setMode: setPetMode,
      hasExisting: hasExistingPets,
      myPets,
      id: petId,
      setId: setPetId,
      selectedExisting: selectedExistingPet,
      newPet,
      newPetErrors,
      updateNewPet,
      speciesList,
      breeds,
    },
    symptoms: {
      common: commonSymptoms,
      toggle: toggleSymptom,
      other: otherSymptoms,
      setOther: setOtherSymptoms,
      photos: photoItems,
      onFilesSelected,
      removePhoto,
      videos: videoItems,
      onVideosSelected,
      removeVideo,
    },
    payment: {
      option: paymentOption,
      setOption: setPaymentOption,
      ticket: paymentTicket,
      error: paymentError,
      isStarting: checkoutMutation.isPending,
      retry: () => bookingResult && startCheckout(bookingResult),
    },
    result: {
      booking: bookingResult,
      submitError,
      submit,
      isSubmitting: bookingMutation.isPending,
    },
  };
}

export type BookingForm = ReturnType<typeof useBookingForm>;
