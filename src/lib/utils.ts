import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getProxiedImageUrl(url: string | null | undefined) {
  if (!url) return '';
  // Only proxy Supabase storage URLs
  if (!url.includes('supabase.co/storage')) return url;
  
  try {
    // Safely encode to base64 for both client and server (Node 18+ supports btoa)
    const base64Url = typeof btoa === 'function' 
      ? btoa(url)
      : typeof Buffer !== 'undefined' 
        ? Buffer.from(url).toString('base64') 
        : '';
        
    if (!base64Url) return url;
      
    // Return our encrypted proxy endpoint
    return `/api/img?q=${encodeURIComponent(base64Url)}`;
  } catch (e) {
    console.error('Failed to proxy image URL:', e);
    return url;
  }
}

/**
 * Interleaves jobs in round-robin order by company so consecutive jobs
 * are from different companies instead of clustering one company together.
 */
export function interleaveJobsByCompany<
  T extends { id: string; company_id?: string | null; companies?: { id?: string; name?: string | null } | null }
>(jobsList: T[]): T[] {
  if (!jobsList || jobsList.length <= 1) return jobsList;

  const buckets = new Map<string, T[]>();
  for (const job of jobsList) {
    const companyKey =
      job.company_id ||
      job.companies?.id ||
      job.companies?.name?.trim().toLowerCase() ||
      job.id;
    let bucket = buckets.get(companyKey);
    if (!bucket) {
      bucket = [];
      buckets.set(companyKey, bucket);
    }
    bucket.push(job);
  }

  const queue = Array.from(buckets.values());
  const result: T[] = [];
  let index = 0;

  while (queue.length > 0) {
    const bucket = queue[index];
    const nextJob = bucket.shift();
    if (nextJob) {
      result.push(nextJob);
    }
    if (bucket.length === 0) {
      queue.splice(index, 1);
      if (queue.length > 0) {
        index = index % queue.length;
      }
    } else {
      index = (index + 1) % queue.length;
    }
  }

  return result;
}
