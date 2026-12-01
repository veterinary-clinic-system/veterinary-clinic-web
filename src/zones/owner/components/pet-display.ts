import { Pet } from '@/types/models';
import { diffVnMonths, diffVnYears } from '@/utils/format';
import { displayPetName } from '@/utils/pet-name';

export function petAgeLabel(birthDate: string | null, now: Date = new Date()): string | null {
  if (!birthDate) return null;

  const years = diffVnYears(birthDate, now);
  if (years >= 1) return `${years} tuổi`;

  const months = diffVnMonths(birthDate, now);
  if (months >= 1) return `${months} tháng tuổi`;
  return 'Dưới 1 tháng tuổi';
}

export function petBreedLabel(pet: Pet): string {
  const breed = pet.breed?.breedName;
  const species = pet.breed?.species?.speciesName;
  if (breed && species) return `${breed} · ${species}`;
  return breed ?? species ?? 'Chưa rõ giống';
}

export function petAlerts(pet: Pet): { tone: 'danger' | 'warning'; label: string }[] {
  const alerts: { tone: 'danger' | 'warning'; label: string }[] = [];
  if (pet.allergies.length > 0) {
    alerts.push({ tone: 'danger', label: `Dị ứng: ${pet.allergies.join(', ')}` });
  }
  if (pet.chronicConditions.length > 0) {
    alerts.push({ tone: 'warning', label: `Bệnh mãn tính: ${pet.chronicConditions.join(', ')}` });
  }
  return alerts;
}

/** Hồ sơ cũ có thể mang tên toàn khoảng trắng (trước khi API chặn) - không để thẻ mất tiêu đề. */
export function petDisplayName(pet: Pick<Pet, 'name'>): string {
  return displayPetName(pet.name);
}
