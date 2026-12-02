export function formatCedi(amount: number): string {
  const formatted = amount.toLocaleString('en-GH', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `GH₵ ${formatted}`;
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString('en-GH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function isValidGhanaPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return (digits.length === 10 && digits.startsWith('0')) || (digits.length === 12 && digits.startsWith('233'));
}

export function generateOrderReference(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `TRF-${num}`;
}
