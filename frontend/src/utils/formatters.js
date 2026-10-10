export function formatDate(value) {
  if (!value) {
    return '-';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString('en-IN');
}

export function formatTime(value) {
  if (!value) {
    return '-';
  }

  return String(value).slice(0, 5);
}

export function formatCurrency(value) {
  const amount = Number(value || 0);

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getApiErrorMessage(error, fallback = 'Request failed.') {
  if (typeof error?.response?.data === 'string' && error.response.data.trim()) {
    return error.response.data;
  }
  return error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;
}
