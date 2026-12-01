import { Input, Select } from '@/components/basic';
import { Gender } from '@/types/enums';
import { GENDER_LABEL_VI } from '@/utils/display';
import { todayLocalIso } from '@/utils/format';
import { displayPetName, PET_NAME_MAX_LENGTH } from '@/utils/pet-name';
import { BookingForm } from '../use-booking-form';

type Step5Errors = BookingForm['step5Errors'];

export function StepOwnerPet({
  owner,
  pet,
  errors,
}: {
  owner: BookingForm['owner'];
  pet: BookingForm['pet'];
  errors: Step5Errors;
}) {
  return (
    <section aria-labelledby="buoc-thong-tin" data-booking-step="5">
      <h2 id="buoc-thong-tin" className="text-lg font-semibold text-foreground">
        Thông tin chủ nuôi và thú cưng
      </h2>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <Input
            type="tel"
            label="Số điện thoại *"
            value={owner.phone}
            readOnly={owner.isLoggedIn}
            error={errors.phone}
            onChange={(e) => owner.changePhone(e.target.value)}
            className="w-full read-only:bg-surface-muted"
          />
          {}
          <p aria-live="polite" className="mt-1 text-xs">
            {owner.lookupState === 'loading' && (
              <span className="text-muted">Đang tra cứu trong hệ thống...</span>
            )}
            {owner.lookupState === 'found' && !owner.isLoggedIn && (
              <span className="text-primary">
                Số điện thoại đã có hồ sơ — vui lòng nhập họ tên để xác nhận đặt lịch.
              </span>
            )}
            {owner.lookupState === 'new' && (
              <span className="text-muted">Số này chưa có hồ sơ - vui lòng nhập họ tên.</span>
            )}
          </p>
        </div>

        <div>
          <Input
            label="Họ và tên *"
            value={owner.fullName}
            readOnly={owner.nameIsReadOnly}
            error={errors.fullName}
            onChange={(e) => owner.setFullName(e.target.value)}
            className="w-full read-only:bg-surface-muted"
          />
        </div>

        <div className="sm:col-span-2">
          <Input
            type="email"
            label="Email (không bắt buộc)"
            value={owner.email}
            onChange={(e) => owner.setEmail(e.target.value)}
            className="w-full"
          />
        </div>
      </div>

      <div className="mt-6 border-t border-border pt-4">
        <h3 className="font-medium text-foreground">Thú cưng</h3>

        {pet.hasExisting && (
          <div role="group" aria-label="Cách chọn thú cưng" className="mt-2 flex gap-2 text-sm">
            <button
              type="button"
              aria-pressed={pet.mode === 'existing'}
              onClick={() => pet.setMode('existing')}
              className={
                'rounded-lg px-3 py-1.5 ' +
                (pet.mode === 'existing'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface-muted text-muted')
              }
            >
              Chọn thú cưng đã có
            </button>
            <button
              type="button"
              aria-pressed={pet.mode === 'new'}
              onClick={() => pet.setMode('new')}
              className={
                'rounded-lg px-3 py-1.5 ' +
                (pet.mode === 'new'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface-muted text-muted')
              }
            >
              Thêm thú cưng mới
            </button>
          </div>
        )}

        {pet.mode === 'existing' ? (
          <ExistingPetPicker pet={pet} error={errors.pet} />
        ) : (
          <NewPetFields pet={pet} errors={errors} />
        )}
      </div>
    </section>
  );
}

function ExistingPetPicker({ pet, error }: { pet: BookingForm['pet']; error?: string }) {
  return (
    <fieldset className="mt-3 space-y-2">
      <legend className="sr-only">Chọn thú cưng đã có trong hồ sơ</legend>
      {error && (
        <p role="alert" tabIndex={-1} className="text-sm text-danger">
          {error}
        </p>
      )}
      {pet.myPets?.map((item) => (
        <label
          key={item.id}
          className={
            'flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 text-sm ' +
            (pet.id === item.id ? 'border-primary bg-primary/5' : 'border-border')
          }
        >
          <input
            type="radio"
            name="petId"
            checked={pet.id === item.id}
            onChange={() => pet.setId(item.id)}
            className="h-4 w-4 shrink-0 accent-primary"
          />
          <span className="min-w-0 break-words text-foreground">{displayPetName(item.name)}</span>
          {item.breed?.breedName && (
            <span className="shrink-0 text-muted">· {item.breed.breedName}</span>
          )}
        </label>
      ))}
    </fieldset>
  );
}

function NewPetFields({ pet, errors }: { pet: BookingForm['pet']; errors: Step5Errors }) {
  const { newPet, newPetErrors, updateNewPet } = pet;

  return (
    <div className="mt-3 grid gap-4 sm:grid-cols-2">
      <Input
        label="Tên thú cưng *"
        value={newPet.name}
        maxLength={PET_NAME_MAX_LENGTH}
        error={errors.petName ?? newPetErrors.name}
        onChange={(e) => updateNewPet({ name: e.target.value })}
        className="w-full"
      />

      <Select
        label="Giới tính"
        value={newPet.gender}
        onChange={(value) => updateNewPet({ gender: value as Gender })}
        options={Object.values(Gender).map((g) => ({ value: g, label: GENDER_LABEL_VI[g] }))}
        className="w-full"
      />

      <Select
        label="Loài *"
        value={newPet.speciesId}
        error={!newPet.speciesId ? errors.breed : undefined}
        onChange={(value) => updateNewPet({ speciesId: value, breedId: '' })}
        options={[
          { value: '', label: '-- Chọn loài --' },
          ...(pet.speciesList ?? []).map((s) => ({ value: s.id, label: s.speciesName })),
        ]}
        className="w-full"
      />

      <Select
        label="Giống *"
        value={newPet.breedId}
        error={newPet.speciesId ? errors.breed : undefined}
        onChange={(value) => updateNewPet({ breedId: value })}
        disabled={!newPet.speciesId}
        hint={!newPet.speciesId ? 'Chọn loài trước để hiện danh sách giống.' : undefined}
        options={[
          { value: '', label: '-- Chọn giống --' },
          ...(pet.breeds ?? []).map((b) => ({ value: b.id, label: b.breedName })),
        ]}
        className="w-full"
      />

      <Input
        type="number"
        label="Cân nặng (kg)"
        min="0"
        step="0.1"
        value={newPet.weight}
        error={newPetErrors.weight}
        onChange={(e) => updateNewPet({ weight: e.target.value })}
        className="w-full"
      />

      <Input
        type="date"
        label="Ngày sinh"
        max={todayLocalIso()}
        value={newPet.birthDate}
        error={newPetErrors.birthDate}
        onChange={(e) => updateNewPet({ birthDate: e.target.value })}
        className="w-full"
      />
    </div>
  );
}
