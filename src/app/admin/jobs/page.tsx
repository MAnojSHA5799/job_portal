"use client";

import React, { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Card, Badge, Button, Input } from '@/components/ui';
import { 
  Search, 
  Filter, 
  MoreHorizontal, 
  Check, 
  X, 
  Zap, 
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Trash2,
  FileText,
  Eye,
  Plus,
  Save,
  Briefcase,
  Clock,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  MapPin,
  Pencil,
  FileDown,
  Globe,
  Sparkles,
  RefreshCcw,
  ArrowLeft,
  Star,
  Wand2,
  Building2,
  Calendar
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { enhanceJobSEO } from '@/lib/seo-enhancer';
import { stripHtmlToPlainText } from '@/components/admin/JobForm';

interface Job {
  id: string;
  title: string;
  description: string;
  location: string;
  salary_range: string;
  job_type: string;
  experience_level: string;
  category: string;
  apply_link: string;
  source_url: string;
  company_id: string;
  is_approved: boolean;
  is_deleted: boolean;
  date_posted: string | null;
  valid_through: string | null;
  url_slug: string | null;
  created_at: string;
  seo_score?: number;
  focus_keyword?: string | null;
  seo_title?: string | null;
  meta_description?: string | null;
  content_html?: string | null;
  companies: {
    name: string;
    url_slug: string | null;
  };
}

export default function JobsQueue() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCompanyId = searchParams?.get('company') || 'all';

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [viewingJob, setViewingJob] = useState<Job | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkEnhancing, setIsBulkEnhancing] = useState(false);
  const [enhancingJobIds, setEnhancingJobIds] = useState<Set<string>>(new Set());
  const [enhancingProgress, setEnhancingProgress] = useState({ current: 0, total: 0 });
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [companies, setCompanies] = useState<any[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(initialCompanyId);
  const initialTab = (searchParams?.get('tab') as 'all' | 'published' | 'drafts' | 'trash' | 'expired') || 'all';
  const [activeTab, setActiveTab] = useState<'all' | 'published' | 'drafts' | 'trash' | 'expired'>(initialTab);
  const [selectedValidity, setSelectedValidity] = useState<'all' | 'valid' | 'expired'>('all');
  const [dateRange, setDateRange] = useState({
    start: '',
    end: ''
  });

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'warning' | 'success' } | null>(null);

  const showToast = (message: string, type: 'error' | 'warning' | 'success' = 'warning') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const [stats, setStats] = useState({
    total: 0,
    published: 0,
    drafts: 0,
    trash: 0,
    expired: 0
  });

  const formatSalary = (salary: string | null) => {
    if (!salary || salary.toLowerCase().includes('not available')) return 'Not disclosed';
    return salary;
  };

  const handleCompanyChange = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setCurrentPage(1);
  };

  const handleTabChange = (tab: 'all' | 'published' | 'drafts' | 'trash' | 'expired') => {
    setActiveTab(tab);
    setCurrentPage(1);
  };

  const handleResetAllFilters = () => {
    setSelectedCompanyId('all');
    setSearchQuery('');
    setDebouncedSearchQuery('');
    setDateRange({ start: '', end: '' });
    setActiveTab('all');
    setCurrentPage(1);
  };

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const from = (currentPage - 1) * itemsPerPage;
      const to = from + itemsPerPage - 1;

      let query = supabase
        .from('jobs')
        .select(`
          *,
          companies (
            name,
            url_slug
          )
        `, { count: 'exact' })
        .order('created_at', { ascending: false });

      if (selectedCompanyId !== 'all') {
        query = query.eq('company_id', selectedCompanyId);
      }

      if (dateRange.start) {
        query = query.gte('created_at', dateRange.start);
      }
      if (dateRange.end) {
        // Add one day to end date to include the full day
        const endDate = new Date(dateRange.end);
        endDate.setDate(endDate.getDate() + 1);
        query = query.lt('created_at', endDate.toISOString().split('T')[0]);
      }

      if (activeTab === 'trash') {
        query = query.eq('is_deleted', true);
      } else if (activeTab === 'expired') {
        const today = new Date().toISOString().split('T')[0];
        query = query.lt('valid_through', today).eq('is_deleted', false);
      } else {
        query = query.eq('is_deleted', false);
        if (activeTab === 'published') {
          query = query.eq('is_approved', true);
        } else if (activeTab === 'drafts') {
          query = query.eq('is_approved', false);
        }
      }

      const term = debouncedSearchQuery.trim();
      if (term) {
        const matchedCompIds = companies
          .filter(c => c.name?.toLowerCase().includes(term.toLowerCase()))
          .map(c => c.id);

        const orClauses = [
          `title.ilike.%${term}%`,
          `category.ilike.%${term}%`,
          `location.ilike.%${term}%`
        ];
        if (matchedCompIds.length > 0) {
          orClauses.push(`company_id.in.(${matchedCompIds.join(',')})`);
        }
        query = query.or(orClauses.join(','));
      }

      query = query.range(from, to);

      const { data, error, count } = await query;
      if (error) {
        // If range was out of bounds (PGRST103), fallback safely to page 1
        if (error.code === 'PGRST103' && currentPage > 1) {
          setCurrentPage(1);
          return;
        }
        throw error;
      }
      
      setJobs(data || []);
      setTotalCount(count || 0);
    } catch (error) {
      console.error('Error fetching jobs:', error);
      setJobs([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const today = new Date().toISOString().split('T')[0];

      let totalQuery = supabase.from('jobs').select('*', { count: 'exact', head: true }).eq('is_deleted', false);
      let publishedQuery = supabase.from('jobs').select('*', { count: 'exact', head: true }).eq('is_approved', true).eq('is_deleted', false);
      let draftsQuery = supabase.from('jobs').select('*', { count: 'exact', head: true }).eq('is_approved', false).eq('is_deleted', false);
      let expiredQuery = supabase.from('jobs').select('*', { count: 'exact', head: true }).lt('valid_through', today).eq('is_deleted', false);
      let trashQuery = supabase.from('jobs').select('*', { count: 'exact', head: true }).eq('is_deleted', true);

      if (selectedCompanyId !== 'all') {
        totalQuery = totalQuery.eq('company_id', selectedCompanyId);
        publishedQuery = publishedQuery.eq('company_id', selectedCompanyId);
        draftsQuery = draftsQuery.eq('company_id', selectedCompanyId);
        expiredQuery = expiredQuery.eq('company_id', selectedCompanyId);
        trashQuery = trashQuery.eq('company_id', selectedCompanyId);
      }

      if (dateRange.start) {
        totalQuery = totalQuery.gte('created_at', dateRange.start);
        publishedQuery = publishedQuery.gte('created_at', dateRange.start);
        draftsQuery = draftsQuery.gte('created_at', dateRange.start);
        expiredQuery = expiredQuery.gte('created_at', dateRange.start);
        trashQuery = trashQuery.gte('created_at', dateRange.start);
      }
      if (dateRange.end) {
        const endDate = new Date(dateRange.end);
        endDate.setDate(endDate.getDate() + 1);
        const endIso = endDate.toISOString().split('T')[0];
        totalQuery = totalQuery.lt('created_at', endIso);
        publishedQuery = publishedQuery.lt('created_at', endIso);
        draftsQuery = draftsQuery.lt('created_at', endIso);
        expiredQuery = expiredQuery.lt('created_at', endIso);
        trashQuery = trashQuery.lt('created_at', endIso);
      }

      const [
        { count: total },
        { count: published },
        { count: drafts },
        { count: expired },
        { count: trash }
      ] = await Promise.all([
        totalQuery,
        publishedQuery,
        draftsQuery,
        expiredQuery,
        trashQuery
      ]);

      setStats({
        total: total || 0,
        published: published || 0,
        drafts: drafts || 0,
        trash: trash || 0,
        expired: expired || 0
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchCompanies = async () => {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('id, name, url_slug')
        .order('name');
      if (error) throw error;
      setCompanies(data || []);
    } catch (error) {
      console.error('Error fetching companies:', error);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [currentPage, itemsPerPage, selectedCompanyId, activeTab, dateRange, debouncedSearchQuery]);

  useEffect(() => {
    fetchStats();
  }, [selectedCompanyId, dateRange]);

  // Clear selection whenever the visible list changes context
  useEffect(() => {
    setSelectedIds(new Set());
  }, [currentPage, selectedCompanyId, activeTab, dateRange, debouncedSearchQuery]);

  useEffect(() => {
    fetchCompanies();
  }, []);

  // Debounce search query to prevent lag and race conditions
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleStatusUpdate = async (id: string, approved: boolean) => {
    try {
      const updateData: any = { is_approved: approved };
      if (approved) {
        updateData.created_at = new Date().toISOString();
        updateData.date_posted = new Date().toISOString().split('T')[0];
      }
      const { error } = await supabase
        .from('jobs')
        .update(updateData)
        .eq('id', id);

      if (error) throw error;
      fetchJobs();
      fetchStats();
    } catch (error) {
      alert('Error updating job status');
    }
  };

  const handleMoveToTrash = async (id: string) => {
    try {
      const { error } = await supabase
        .from('jobs')
        .update({ is_deleted: true })
        .eq('id', id);

      if (error) throw error;
      fetchJobs();
      fetchStats();
    } catch (e: any) {
      alert('Error moving to trash: ' + e.message);
    }
  };

  const handleRestoreJob = async (id: string) => {
    try {
      const { error } = await supabase
        .from('jobs')
        .update({ is_deleted: false })
        .eq('id', id);

      if (error) throw error;
      fetchJobs();
      fetchStats();
    } catch (e: any) {
      alert('Error restoring job: ' + e.message);
    }
  };

  const handleDeleteJob = async (id: string) => {
    if (!confirm('Are you sure you want to delete this job PERMANENTLY? This cannot be undone.')) return;
    try {
      const { error } = await supabase.from('jobs').delete().eq('id', id);
      if (error) throw error;
      fetchJobs();
      fetchStats();
    } catch (e: any) {
      alert('Error deleting job: ' + e.message);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isAllSelected = jobs.length > 0 && jobs.every(j => selectedIds.has(j.id));

  const toggleSelectAll = () => {
    setSelectedIds(prev => {
      if (isAllSelected) return new Set();
      const next = new Set(prev);
      jobs.forEach(j => next.add(j.id));
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const permanent = activeTab === 'trash';
    const confirmMsg = permanent
      ? `Delete ${ids.length} job(s) PERMANENTLY? This cannot be undone.`
      : `Move ${ids.length} job(s) to Trash?`;
    if (!confirm(confirmMsg)) return;

    setIsBulkDeleting(true);
    try {
      const { error } = permanent
        ? await supabase.from('jobs').delete().in('id', ids)
        : await supabase.from('jobs').update({ is_deleted: true }).in('id', ids);

      if (error) throw error;

      setSelectedIds(new Set());
      showToast(`${ids.length} job(s) ${permanent ? 'deleted permanently' : 'moved to trash'}.`, 'success');
      fetchJobs();
      fetchStats();
    } catch (e: any) {
      showToast('Error deleting jobs: ' + e.message, 'error');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkEnhance = async (specificIds?: string[]) => {
    // If specificIds are passed, enhance those. Otherwise, select and enhance ALL visible jobs on current page
    let targetJobs: Job[] = [];

    if (specificIds && specificIds.length > 0) {
      targetJobs = jobs.filter(j => specificIds.includes(j.id));
    } else {
      // "click krte hi jitne job page me dikh rhe hai wo select ho jaye fir same sabhi jobs k fix kre"
      const allPageIds = new Set(jobs.map(j => j.id));
      setSelectedIds(allPageIds);
      targetJobs = [...jobs];
    }

    if (!targetJobs.length) {
      showToast('No jobs available to enhance on this page.', 'warning');
      return;
    }

    if (!confirm(`Are you sure you want to AI Enhance ${targetJobs.length} job(s) visible on this page?`)) {
      return;
    }

    setIsBulkEnhancing(true);
    setEnhancingProgress({ current: 0, total: targetJobs.length });
    setEnhancingJobIds(new Set());

    let successCount = 0;
    let failCount = 0;

    try {
      for (const job of targetJobs) {
        // Mark current job as enhancing for row spinner
        setEnhancingJobIds(prev => new Set(prev).add(job.id));

        try {
          const plainDesc = stripHtmlToPlainText(job.description || '');
          if (!job.title?.trim() || !plainDesc.trim()) {
            console.warn(`[AI Enhance] Skipping job ${job.id} (${job.title}) - missing title or description`);
            failCount++;
            continue;
          }

          // Company data resolution matching JobForm.tsx
          const selectedCompany = companies.find(c => c.id === job.company_id);
          const companySlugFallback = (name: string | undefined) => 
            (name || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').trim().replace(/\s+/g, '-');
          const companyData = selectedCompany 
            ? { ...selectedCompany, url_slug: selectedCompany.url_slug || companySlugFallback(selectedCompany.name) } 
            : (job.companies 
                ? { ...job.companies, url_slug: job.companies.url_slug || companySlugFallback(job.companies.name) }
                : { name: 'Gethyrd', url_slug: 'gethyrd' });

          const enhanced = await enhanceJobSEO(job, companyData);

          let mappedJobType = job.job_type;
          if (enhanced.employment_type_schema) {
            if (enhanced.employment_type_schema === 'FULL_TIME') mappedJobType = 'Full-time';
            else if (enhanced.employment_type_schema === 'INTERN') mappedJobType = 'Full-time';
            else if (enhanced.employment_type_schema === 'CONTRACT') mappedJobType = 'Contract';
          }

          const updatePayload: any = {
            focus_keyword: enhanced.focus_keyword,
            seo_title: enhanced.seo_title,
            meta_description: enhanced.meta_description,
            url_slug: enhanced.url_slug,
            description: stripHtmlToPlainText(enhanced.content_html),
            content_html: enhanced.content_html,
            job_type: mappedJobType,
            salary_range: enhanced.salary_display || job.salary_range,
            experience_level: enhanced.experience_raw || job.experience_level,
            seo_score: enhanced.seo_score,
          };

          const { error } = await supabase
            .from('jobs')
            .update(updatePayload)
            .eq('id', job.id);

          if (error) {
            console.error(`[AI Enhance] Supabase error for ${job.id}:`, error);
            failCount++;
          } else {
            successCount++;
            // Immediately update local state so table reflects the new score and title in real-time
            setJobs(prevJobs => prevJobs.map(j => j.id === job.id ? { ...j, ...updatePayload } : j));
          }
        } catch (err) {
          console.error(`[AI Enhance] Error enhancing job ${job.id}:`, err);
          failCount++;
        } finally {
          setEnhancingProgress(prev => ({ ...prev, current: prev.current + 1 }));
          setEnhancingJobIds(prev => {
            const next = new Set(prev);
            next.delete(job.id);
            return next;
          });
        }
      }

      showToast(`AI Enhancement finished: ${successCount} enhanced${failCount > 0 ? `, ${failCount} skipped/failed` : ''}!`, 'success');
      fetchJobs();
      fetchStats();
    } catch (error: any) {
      console.error('Bulk Enhancement Error:', error);
      showToast('Error during bulk enhancement: ' + (error?.message || ''), 'error');
    } finally {
      setIsBulkEnhancing(false);
      setEnhancingJobIds(new Set());
    }
  };

  const handleDateRangeChange = (type: 'start' | 'end', val: string) => {
    setDateRange(prev => ({ ...prev, [type]: val }));
    setCurrentPage(1);
  };

  const handleClearDateRange = () => {
    setDateRange({ start: '', end: '' });
    setCurrentPage(1);
  };

  const handleBulkRestore = async () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setIsBulkDeleting(true);
    try {
      const { error } = await supabase
        .from('jobs')
        .update({ is_deleted: false })
        .in('id', ids);

      if (error) throw error;

      setSelectedIds(new Set());
      showToast(`${ids.length} job(s) restored from trash.`, 'success');
      fetchJobs();
      fetchStats();
    } catch (e: any) {
      showToast('Error restoring jobs: ' + e.message, 'error');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleRestoreAllTrash = async () => {
    const companyName = companies.find(c => c.id === selectedCompanyId)?.name;
    const promptMsg = selectedCompanyId !== 'all'
      ? `Restore all ${totalCount} trash job(s) for ${companyName || 'this company'}?`
      : `Restore all ${totalCount} trash job(s)?`;
    if (!confirm(promptMsg)) return;

    setLoading(true);
    try {
      let query = supabase.from('jobs').update({ is_deleted: false }).eq('is_deleted', true);
      if (selectedCompanyId !== 'all') {
        query = query.eq('company_id', selectedCompanyId);
      }
      const { error } = await query;
      if (error) throw error;

      showToast('All trash jobs restored successfully.', 'success');
      fetchJobs();
      fetchStats();
    } catch (e: any) {
      showToast('Error restoring jobs: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAllJobs = async () => {
    const permanent = activeTab === 'trash';
    setIsDeletingAll(true);
    try {
      let deleteQuery = supabase.from('jobs');
      if (permanent) {
        // Permanently delete all jobs in trash
        let q = deleteQuery.delete().eq('is_deleted', true);
        if (selectedCompanyId !== 'all') q = q.eq('company_id', selectedCompanyId);
        const { error } = await q;
        if (error) throw error;
      } else if (activeTab === 'expired') {
        const today = new Date().toISOString().split('T')[0];
        let q = supabase.from('jobs').update({ is_deleted: true }).lt('valid_through', today).eq('is_deleted', false);
        if (selectedCompanyId !== 'all') q = q.eq('company_id', selectedCompanyId);
        const { error } = await q;
        if (error) throw error;
      } else if (activeTab === 'published') {
        let q = supabase.from('jobs').update({ is_deleted: true }).eq('is_approved', true).eq('is_deleted', false);
        if (selectedCompanyId !== 'all') q = q.eq('company_id', selectedCompanyId);
        const { error } = await q;
        if (error) throw error;
      } else if (activeTab === 'drafts') {
        let q = supabase.from('jobs').update({ is_deleted: true }).eq('is_approved', false).eq('is_deleted', false);
        if (selectedCompanyId !== 'all') q = q.eq('company_id', selectedCompanyId);
        const { error } = await q;
        if (error) throw error;
      } else {
        // 'all' tab — soft delete all non-deleted jobs
        let q = supabase.from('jobs').update({ is_deleted: true }).eq('is_deleted', false);
        if (selectedCompanyId !== 'all') q = q.eq('company_id', selectedCompanyId);
        const { error } = await q;
        if (error) throw error;
      }
      setIsDeleteAllModalOpen(false);
      setSelectedIds(new Set());
      showToast(
        permanent ? 'All trash jobs deleted permanently.' : 'All jobs moved to trash.',
        'success'
      );
      fetchJobs();
      fetchStats();
    } catch (e: any) {
      showToast('Error deleting all jobs: ' + e.message, 'error');
    } finally {
      setIsDeletingAll(false);
    }
  };

  const handleExport = async () => {
    try {
      const { data, error } = await supabase
        .from('jobs')
        .select(`
          *,
          companies(name)
        `)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Supabase query error:', error);
        throw error;
      }
      if (!data) return;

      const csvHeader = 'ID,Title,Company,Location,Type,Salary Range,Status,Created At\n';
      const csvRows = data.map((job: any) => {
        return `"${job.id}","${(job.title || '').replace(/"/g, '""')}","${(job.companies?.name || '').replace(/"/g, '""')}","${(job.location || '').replace(/"/g, '""')}","${job.type || ''}","${(job.salary_range || '').replace(/"/g, '""')}","${job.is_approved ? 'Approved' : 'Pending'}","${new Date(job.created_at).toLocaleString()}"`;
      }).join('\n');
      const csvContent = csvHeader + csvRows;

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `jobs_export_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Error exporting jobs:', err);
      alert('Failed to export jobs');
    }
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  const getPaginationItems = (): (number | string)[] => {
    if (totalPages <= 1) return totalPages === 1 ? [1] : [];
    
    if (totalPages <= 9) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, 6, '...-end', totalPages];
    }

    if (currentPage >= totalPages - 3) {
      return [1, '...-start', totalPages - 5, totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }

    return [
      1,
      '...-start',
      currentPage - 2,
      currentPage - 1,
      currentPage,
      currentPage + 1,
      currentPage + 2,
      '...-end',
      totalPages
    ];
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20">
      {/* Background decoration */}
      <div className="fixed top-0 left-0 w-full h-96 bg-gradient-to-b from-indigo-50/50 to-transparent -z-10" />
      
      <div className="max-w-[1600px] mx-auto p-6 md:p-10 space-y-10">
        {/* Header Section */}
        <div 
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="space-y-1">
            <h1 
              className="text-3xl font-black text-gray-900 tracking-tight flex items-center gap-3"
            >
              {activeTab === 'all' ? 'All Jobs' : activeTab === 'published' ? 'Published Jobs' : activeTab === 'drafts' ? 'Draft Jobs' : activeTab === 'trash' ? 'Trash' : 'Expired Jobs'} <Badge className="bg-indigo-600 text-white border-0 font-bold">{totalCount}</Badge>
            </h1>
            <p 
              className="text-gray-500 font-medium"
            >
              Manage, audit, and optimize your manufacturing job postings.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button 
              variant="outline" 
              onClick={() => { fetchJobs(); fetchStats(); }} 
              disabled={loading}
              className="h-11 w-11 p-0 border-gray-200 bg-white hover:bg-gray-50 transition-all rounded-xl shadow-sm"
              title="Refresh"
            >
              <RefreshCcw className={cn("h-4 w-4 text-gray-600", loading && "animate-spin")} />
            </Button>

            <Button 
              variant="outline" 
              onClick={handleExport} 
              className="h-11 px-5 border-gray-200 bg-white hover:bg-gray-50 transition-all rounded-xl shadow-sm font-bold text-gray-700 whitespace-nowrap flex items-center justify-center"
            >
              <FileDown className="mr-2 h-4 w-4 shrink-0" /> Export
            </Button>

            {/* ALL AI ENHANCE Button */}
            <Button
              onClick={() => handleBulkEnhance()}
              disabled={isBulkEnhancing || loading || jobs.length === 0}
              className="h-11 px-5 bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:from-indigo-700 hover:to-purple-700 text-white shadow-lg shadow-indigo-100 transition-all font-black rounded-xl border-0 whitespace-nowrap flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isBulkEnhancing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>Enhancing {enhancingProgress.current}/{enhancingProgress.total}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-amber-300 fill-amber-300 shrink-0" />
                  <span>ALL AI ENHANCE</span>
                </>
              )}
            </Button>

            <Link href="/admin/jobs/new">
              <Button className="h-11 px-6 bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-100 transition-all font-black rounded-xl border-0 whitespace-nowrap flex items-center justify-center">
                <Plus className="mr-2 h-4 w-4 shrink-0" /> POST NEW JOB
              </Button>
            </Link>

            {/* Restore All in Trash Button */}
            {activeTab === 'trash' && totalCount > 0 && (
              <Button
                variant="outline"
                onClick={handleRestoreAllTrash}
                disabled={loading}
                className="h-11 px-5 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-all rounded-xl shadow-sm font-bold whitespace-nowrap flex items-center justify-center"
              >
                <RefreshCcw className="mr-2 h-4 w-4 shrink-0" />
                RESTORE ALL
              </Button>
            )}
            {/* Delete All Button */}
            <Button
              variant="outline"
              onClick={() => setIsDeleteAllModalOpen(true)}
              disabled={loading || totalCount === 0}
              className="h-11 px-5 border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-all rounded-xl shadow-sm font-bold whitespace-nowrap flex items-center justify-center"
            >
              <Trash2 className="mr-2 h-4 w-4 shrink-0" />
              {activeTab === 'trash' ? 'EMPTY TRASH' : 'DELETE ALL'}
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
          {[
            { label: 'All Jobs', value: stats.total, icon: Briefcase, color: 'indigo', type: 'all' },
            { label: 'Published', value: stats.published, icon: CheckCircle2, color: 'emerald', type: 'published' },
            { label: 'Drafts', value: stats.drafts, icon: FileText, color: 'orange', type: 'drafts' },
            { label: 'Trash', value: stats.trash, icon: Trash2, color: 'rose', type: 'trash' },
            { label: 'Expired', value: stats.expired, icon: Clock, color: 'slate', type: 'expired' }
          ].map((stat, i) => (
            <div
              key={i}
              className="cursor-pointer"
              onClick={() => handleTabChange(stat.type as any)}
            >
              <Card className={cn(
                "p-6 border-0 shadow-sm rounded-3xl overflow-hidden relative group h-full transition-all",
                activeTab === stat.type ? "bg-white ring-2 ring-indigo-500 shadow-xl" : "bg-white opacity-80 hover:opacity-100"
              )}>
                <div className="flex items-center gap-4 relative z-10">
                  <div className={cn(
                    "p-3 rounded-2xl transition-all",
                    activeTab === stat.type ? `bg-${stat.color}-600 text-white` : `bg-${stat.color}-50 text-${stat.color}-600 group-hover:bg-${stat.color}-600 group-hover:text-white`
                  )}>
                    <stat.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{stat.label}</p>
                    <h3 className="text-xl font-black text-gray-900">{stat.value}</h3>
                  </div>
                </div>
              </Card>
            </div>
          ))}
        </div>

        {/* Status Tabs UI */}
        <div className="flex items-center gap-1 bg-white/50 p-1.5 rounded-2xl w-fit shadow-sm border border-gray-100">
          {[
            { id: 'all', label: 'All' },
            { id: 'published', label: 'Published' },
            { id: 'drafts', label: 'Drafts' },
            { id: 'trash', label: 'Trash' },
            { id: 'expired', label: 'Expired' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id as any)}
              className={cn(
                "px-6 py-2.5 text-xs font-black uppercase tracking-widest rounded-xl transition-all",
                activeTab === tab.id 
                  ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100" 
                  : "text-gray-400 hover:text-gray-600 hover:bg-gray-100/50"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filters & Table Section */}
        <div 
          className="space-y-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="relative w-full lg:max-w-md group">
              <Search className="absolute left-4 top-3.5 h-5 w-5 text-gray-400 group-focus-within:text-indigo-600 transition-colors" />
              <Input 
                placeholder="Search jobs, categories, or cities..." 
                className="w-full h-12 pl-12 pr-10 bg-white border-0 shadow-sm rounded-2xl focus:ring-2 focus:ring-indigo-100 transition-all text-sm font-bold"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3.5 top-3.5 text-gray-400 hover:text-gray-600 transition-colors p-0.5 rounded-full hover:bg-gray-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto">
              {/* Company Filter */}
              <div className="flex items-center gap-2 bg-white px-3 h-12 rounded-2xl shadow-sm border border-transparent focus-within:border-indigo-100 transition-all w-full sm:w-auto">
                <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                <select 
                  value={selectedCompanyId}
                  onChange={(e) => handleCompanyChange(e.target.value)}
                  className="bg-transparent border-0 text-sm font-bold text-gray-900 focus:ring-0 outline-none w-full sm:w-auto min-w-[120px] max-w-[160px] cursor-pointer"
                >
                  <option value="all">All Companies</option>
                  {companies.map(company => (
                    <option key={company.id} value={company.id}>{company.name}</option>
                  ))}
                </select>
              </div>

              {/* Date Range Filter */}
              <div className="flex items-center gap-3 bg-white px-4 h-12 rounded-2xl shadow-sm border border-transparent transition-all w-full sm:w-auto">
                <Calendar className="w-5 h-5 text-gray-400 shrink-0" />
                <div className="flex items-center gap-2 flex-1">
                  <input 
                    type="date" 
                    value={dateRange.start}
                    onChange={(e) => handleDateRangeChange('start', e.target.value)}
                    className="bg-transparent border-0 text-xs font-bold text-gray-900 focus:ring-0 outline-none w-full sm:w-auto p-0 cursor-pointer"
                  />
                  <span className="text-gray-300 text-xs font-black">-</span>
                  <input 
                    type="date" 
                    value={dateRange.end}
                    onChange={(e) => handleDateRangeChange('end', e.target.value)}
                    className="bg-transparent border-0 text-xs font-bold text-gray-900 focus:ring-0 outline-none w-full sm:w-auto p-0 cursor-pointer"
                  />
                </div>
                {(dateRange.start || dateRange.end) && (
                  <button 
                    onClick={handleClearDateRange}
                    className="ml-2 text-gray-400 hover:text-rose-500 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Bulk Selection Action Bar */}
          {selectedIds.size > 0 && (
            <div className="flex items-center justify-between gap-4 bg-gray-900 text-white px-6 py-4 rounded-2xl shadow-lg">
              <p className="text-xs font-black uppercase tracking-widest">
                {selectedIds.size} job{selectedIds.size > 1 ? 's' : ''} selected
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs font-bold text-gray-300 hover:text-white transition-colors px-3"
                >
                  Clear
                </button>
                {activeTab !== 'trash' && (
                  <Button
                    onClick={() => handleBulkEnhance(Array.from(selectedIds))}
                    disabled={isBulkEnhancing}
                    className="h-10 px-5 bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl border-0 font-black text-xs uppercase tracking-widest flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                  >
                    {isBulkEnhancing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-amber-300 fill-amber-300" />}
                    AI Enhance Selected ({selectedIds.size})
                  </Button>
                )}
                {activeTab === 'trash' && (
                  <Button
                    onClick={handleBulkRestore}
                    disabled={isBulkDeleting}
                    className="h-10 px-5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl border-0 font-black text-xs uppercase tracking-widest flex items-center gap-2"
                  >
                    <RefreshCcw className="h-4 w-4" />
                    Restore Selected
                  </Button>
                )}
                <Button
                  onClick={handleBulkDelete}
                  disabled={isBulkDeleting}
                  className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl border-0 font-black text-xs uppercase tracking-widest flex items-center gap-2"
                >
                  {isBulkDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  {activeTab === 'trash' ? 'Delete Permanently' : 'Move to Trash'}
                </Button>
              </div>
            </div>
          )}

          <Card className="border-0 shadow-xl shadow-gray-200/50 bg-white rounded-[32px] overflow-visible">
            <div className="overflow-x-auto overflow-visible pb-10">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-gray-50/50 border-b border-gray-100">
                    <th className="px-6 py-5 w-12">
                      <input
                        type="checkbox"
                        checked={isAllSelected}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-gray-300 accent-indigo-600 cursor-pointer"
                      />
                    </th>
                    <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Job Information</th>
                    <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Location & Pay</th>
                    {/* <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Posted Date</th> */}
                    <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">SEO Score</th>
                    <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Status</th>
                    <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-32 text-center">
                        <div className="flex flex-col items-center gap-4">
                          <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
                          <p className="text-sm font-bold text-gray-400 uppercase tracking-widest animate-pulse">Loading queue...</p>
                        </div>
                      </td>
                    </tr>
                  ) : jobs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-24 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <div className="w-16 h-16 rounded-full bg-gray-50 flex items-center justify-center">
                            <Briefcase className="h-8 w-8 text-gray-300" />
                          </div>
                          <p className="text-base font-black text-gray-700">No jobs found in this view</p>
                          <p className="text-xs font-semibold text-gray-400 max-w-sm">
                            {activeTab !== 'trash' && stats.trash > 0 && selectedCompanyId !== 'all' ? (
                              <span>This company has {stats.trash} job{stats.trash > 1 ? 's' : ''} in the Trash tab.</span>
                            ) : (
                              <span>Try adjusting your company, date range, search query, or status tab.</span>
                            )}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            {activeTab !== 'trash' && stats.trash > 0 && selectedCompanyId !== 'all' && (
                              <Button
                                size="sm"
                                onClick={() => handleTabChange('trash')}
                                className="h-9 px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold"
                              >
                                View {stats.trash} in Trash
                              </Button>
                            )}
                            {(selectedCompanyId !== 'all' || searchQuery || dateRange.start || dateRange.end || activeTab !== 'all') && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={handleResetAllFilters}
                                className="h-9 px-4 rounded-xl border-gray-200 text-xs font-bold"
                              >
                                Clear All Filters
                              </Button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    jobs.map((job, index) => (
                        <tr
                          key={job.id}
                          className={cn(
                            "hover:bg-indigo-50/30 transition-all group",
                            selectedIds.has(job.id) && "bg-indigo-50/50"
                          )}
                        >
                        <td className="px-6 py-6">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(job.id)}
                            onChange={() => toggleSelectOne(job.id)}
                            className="h-4 w-4 rounded border-gray-300 accent-indigo-600 cursor-pointer"
                          />
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center font-black text-indigo-600 shadow-sm overflow-hidden shrink-0">
                               {job.title.charAt(0)}
                            </div>
                            <div className="space-y-1">
                              <h4 className="text-sm font-black text-gray-900 line-clamp-1 group-hover:text-indigo-600 transition-colors">{job.title}</h4>
                              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{job.companies?.name}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-bold text-gray-600">
                              <MapPin className="h-3 w-3 text-indigo-500" /> {job.location}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] font-black text-indigo-600 bg-indigo-50 w-fit px-2 py-0.5 rounded-lg">
                              <Star className="h-3 w-3 fill-indigo-600" /> {formatSalary(job.salary_range)}
                            </div>
                          </div>
                        </td>
                        {/* <td className="px-8 py-6">
                          <div className="flex items-center gap-2 text-xs font-bold text-gray-600">
                             <Clock className="w-3.5 h-3.5 text-gray-400" />
                             {new Date(job.created_at).toLocaleDateString()}
                          </div>
                        </td> */}
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-3">
                            <div className={cn(
                              "h-10 w-10 rounded-xl flex items-center justify-center font-black text-sm relative",
                              enhancingJobIds.has(job.id) ? "bg-indigo-100 text-indigo-600" :
                              (job.seo_score || 0) >= 85 ? "bg-emerald-50 text-emerald-600" :
                              (job.seo_score || 0) >= 70 ? "bg-amber-50 text-amber-600" : "bg-rose-50 text-rose-600"
                            )}>
                              {enhancingJobIds.has(job.id) ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                job.seo_score || 0
                              )}
                            </div>
                            {(job.seo_score || 0) < 85 && !enhancingJobIds.has(job.id) && (
                              <Tooltip text="Low SEO Score - Recommended to optimize">
                                <AlertCircle className="h-4 w-4 text-amber-500 cursor-help" />
                              </Tooltip>
                            )}
                          </div>
                        </td>
                        <td className="px-8 py-6">
                           <div className="flex items-center gap-3">
                             <Badge className={cn(
                               "border-0 px-3 py-1 font-black text-[10px] uppercase tracking-widest rounded-lg",
                               job.is_approved ? "bg-emerald-100 text-emerald-700" : "bg-orange-100 text-orange-700"
                             )}>
                               {job.is_approved ? 'Approved' : 'Audit Needed'}
                             </Badge>
                             {!job.is_approved && (
                               <Button 
                                 size="sm" 
                                 onClick={() => handleStatusUpdate(job.id, true)}
                                 className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-black rounded-lg border-0 shadow-sm"
                               >
                                 APPROVE
                               </Button>
                             )}
                           </div>
                        </td>
                        <td className="px-8 py-6 text-right">
                          <div className="flex items-center justify-end gap-2">
                             <a 
                               href={`/jobs/${job.url_slug || job.id}?preview=true`} 
                               target="_blank" 
                               rel="noopener noreferrer"
                             >
                               <Button 
                                 variant="ghost" 
                                 size="icon" 
                                 className="h-9 w-9 rounded-xl hover:bg-indigo-50 hover:text-indigo-600"
                               >
                                 <Eye className="h-4 w-4" />
                               </Button>
                             </a>
                             <Link href={`/admin/jobs/${job.id}/edit`}>
                               <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-amber-50 hover:text-amber-600">
                                 <Pencil className="h-4 w-4" />
                               </Button>
                             </Link>
                             <div className="relative">
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  onClick={() => setOpenDropdownId(openDropdownId === job.id ? null : job.id)}
                                  className="h-9 w-9 rounded-xl hover:bg-gray-100"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                                  {openDropdownId === job.id && (
                                    <>
                                      <div className="fixed inset-0 z-40" onClick={() => setOpenDropdownId(null)} />
                                      <div 
                                        className={cn(
                                          "absolute z-50 w-52 bg-white rounded-2xl shadow-2xl border border-gray-100 p-2 overflow-hidden right-full mr-2",
                                          (jobs.length > 2 ? index >= jobs.length - 2 : index > 0) ? "bottom-0" : "top-0"
                                        )}
                                      >
                                        <button 
                                          onClick={() => { handleStatusUpdate(job.id, !job.is_approved); setOpenDropdownId(null); }}
                                          className={cn(
                                            "flex items-center w-full px-4 py-3 text-xs font-bold rounded-xl transition-colors mb-1",
                                            job.is_approved ? "text-orange-600 hover:bg-orange-50" : "text-emerald-600 hover:bg-emerald-50"
                                          )}
                                        >
                                          {job.is_approved ? <X className="h-4 w-4 mr-3" /> : <Check className="h-4 w-4 mr-3" />}
                                          {job.is_approved ? 'Suspend Listing' : 'Approve Posting'}
                                        </button>
                                        <button 
                                          onClick={() => { handleBulkEnhance([job.id]); setOpenDropdownId(null); }}
                                          disabled={enhancingJobIds.has(job.id)}
                                          className="flex items-center w-full px-4 py-3 text-xs font-bold text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors mb-1 disabled:opacity-50"
                                        >
                                          <Sparkles className="h-4 w-4 mr-3 text-indigo-500 fill-indigo-500" />
                                          {enhancingJobIds.has(job.id) ? 'Enhancing...' : 'AI Enhance Job'}
                                        </button>
                                        <button 
                                          onClick={() => { window.open(job.apply_link, '_blank'); setOpenDropdownId(null); }}
                                          className="flex items-center w-full px-4 py-3 text-xs font-bold text-gray-600 hover:bg-gray-50 rounded-xl transition-colors mb-1"
                                        >
                                          <ExternalLink className="h-4 w-4 mr-3" /> View Source
                                        </button>
                                        <div className="h-px bg-gray-50 my-1" />
                                        {job.is_deleted ? (
                                          <>
                                            <button 
                                              onClick={() => { handleRestoreJob(job.id); setOpenDropdownId(null); }}
                                              className="flex items-center w-full px-4 py-3 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors"
                                            >
                                              <RefreshCcw className="h-4 w-4 mr-3" /> Restore Job
                                            </button>
                                            <button 
                                              onClick={() => { handleDeleteJob(job.id); setOpenDropdownId(null); }}
                                              className="flex items-center w-full px-4 py-3 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                            >
                                              <Trash2 className="h-4 w-4 mr-3" /> Delete Permanently
                                            </button>
                                          </>
                                        ) : (
                                          <button 
                                            onClick={() => { handleMoveToTrash(job.id); setOpenDropdownId(null); }}
                                            className="flex items-center w-full px-4 py-3 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                          >
                                            <Trash2 className="h-4 w-4 mr-3" /> Move to Trash
                                          </button>
                                        )}
                                      </div>
                                    </>
                                  )}
                             </div>
                          </div>
                        </td>
                        </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-8 py-6 bg-gray-50/50 border-t border-gray-100 flex items-center justify-between">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                Showing {totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} records
              </p>
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1 || loading}
                  className="h-10 px-4 rounded-xl border-gray-200 bg-white font-bold"
                >
                  <ChevronLeft className="h-4 w-4 mr-2" /> Previous
                </Button>
                <div className="flex items-center gap-1">
                  {getPaginationItems().map((item, idx) => {
                    if (typeof item === 'string') {
                      return (
                        <span
                          key={`ellipsis-${idx}`}
                          className="h-10 w-8 flex items-center justify-center text-xs font-black text-gray-400 select-none"
                        >
                          ...
                        </span>
                      );
                    }
                    return (
                      <button
                        key={item}
                        onClick={() => setCurrentPage(item)}
                        className={cn(
                          "h-10 w-10 rounded-xl text-xs font-black transition-all",
                          currentPage === item
                            ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100"
                            : "bg-white text-gray-400 hover:bg-gray-50"
                        )}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage >= totalPages || loading}
                  className="h-10 px-4 rounded-xl border-gray-200 bg-white font-bold"
                >
                  Next <ChevronRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Viewing Modal */}
        {viewingJob && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div 
              onClick={() => setViewingJob(null)}
              className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm"
            />
            <div 
              className="relative w-full max-w-[400px] z-10"
            >
              <Card className="p-6 rounded-[32px] hover:shadow-2xl hover:shadow-indigo-600/10 transition-all duration-500 border border-transparent hover:border-indigo-600/20 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] relative overflow-hidden group h-full flex flex-col">
                  {/* Animated top gradient line */}
                  <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-indigo-600 via-indigo-400 to-purple-500 transform origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-500 ease-out" />
                  
                  {/* Close button for modal */}
                  <button 
                    onClick={() => setViewingJob(null)}
                    className="absolute top-4 right-4 w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors z-20"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <div className="flex justify-between items-start mb-5 relative z-10 pr-10">
                      <div className="w-12 h-12 bg-gray-50/80 rounded-xl flex items-center justify-center text-xl font-black text-gray-900 border border-gray-100 shadow-inner group-hover:scale-110 group-hover:-rotate-6 group-hover:text-indigo-600 transition-all duration-300 overflow-hidden shrink-0">
                          {(viewingJob.companies?.name || 'J').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex flex-col items-end gap-1.5 origin-top-right">
                          <button className="w-8 h-8 rounded-full border border-gray-100 flex items-center justify-center text-gray-400 hover:text-rose-500 hover:border-rose-200 transition-all bg-white shadow-sm hover:shadow-md hover:shadow-rose-100 mb-1 group/star">
                              <Star className="w-4 h-4 group-hover/star:fill-rose-500 transition-colors" />
                          </button>
                          <Badge variant="info" className="bg-indigo-600/5 text-indigo-600 border-indigo-600/10 rounded-lg px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300">
                              {viewingJob.job_type || 'Full-time'}
                          </Badge>
                      </div>
                  </div>

                  <div className="mb-4 relative z-10">
                      <h3 className="text-base font-black text-gray-900 leading-[1.3] group-hover:text-indigo-600 transition-colors cursor-pointer line-clamp-2 min-h-[42px]">
                          {viewingJob.title}
                      </h3>
                      <p className="text-gray-400 font-bold text-[11px] mt-1.5 group-hover:text-gray-500 transition-colors">
                          {viewingJob.companies?.name || 'Top Company'}
                      </p>
                  </div>
                  
                  <div className="mb-5 flex-grow relative z-10">
                      <div className="flex flex-wrap items-center gap-y-1.5 text-[11px] text-gray-500 font-bold bg-gray-50/80 p-2.5 rounded-xl group-hover:bg-indigo-600/[0.03] transition-colors duration-300">
                          <div className="flex items-center group-hover:text-indigo-600 transition-colors duration-300">
                            <MapPin className="w-3.5 h-3.5 mr-1.5 text-indigo-600" /> {viewingJob.location || 'Remote'}
                          </div>
                          <span className="mx-2 text-gray-200">|</span>
                          <div className="flex items-center group-hover:text-indigo-600 transition-colors duration-300">
                            <Briefcase className="w-3.5 h-3.5 mr-1.5 text-indigo-600" /> {viewingJob.experience_level || '3-5 Years'}
                          </div>
                      </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 mt-auto pt-5 border-t border-gray-50 group-hover:border-indigo-600/10 transition-colors duration-300 relative z-10">
                      <div className="text-sm font-black text-gray-900 group-hover:text-indigo-600 transition-colors duration-300">
                          {formatSalary(viewingJob.salary_range)}
                      </div>
                      <Button 
                          onClick={() => {
                              router.push(`/admin/jobs/${viewingJob.id}/edit`);
                              setViewingJob(null);
                          }}
                          className="rounded-xl px-4 h-10 text-sm font-black shadow-md shadow-indigo-600/20 hover:shadow-xl hover:shadow-indigo-600/30 transition-all hover:-translate-y-1 flex items-center gap-1.5 group/btn bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                          Edit Job <Pencil className="w-3.5 h-3.5 group-hover/btn:translate-x-1 transition-transform" />
                      </Button>
                  </div>
              </Card>
            </div>
          </div>
        )}

      {/* Delete All Confirmation Modal */}
      {isDeleteAllModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div
            onClick={() => !isDeletingAll && setIsDeleteAllModalOpen(false)}
            className="absolute inset-0 bg-gray-900/70 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full max-w-md">
            <div className="bg-white rounded-[28px] shadow-2xl overflow-hidden">
              {/* Danger top bar */}
              <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-rose-400 to-orange-400" />
              <div className="p-8">
                {/* Icon */}
                <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-rose-50 mx-auto mb-6">
                  <Trash2 className="h-8 w-8 text-rose-600" />
                </div>
                <h2 className="text-xl font-black text-gray-900 text-center mb-2">
                  {activeTab === 'trash' ? 'Permanently Delete All?' : 'Delete All Jobs?'}
                </h2>
                <p className="text-sm text-gray-500 font-medium text-center mb-2">
                  {activeTab === 'trash'
                    ? `This will permanently delete all ${totalCount} job(s) currently in Trash. This action cannot be undone.`
                    : `This will move all ${totalCount} job(s) from the "${activeTab === 'all' ? 'All' : activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}" tab to Trash.`
                  }
                </p>
                <div className="flex items-start gap-3 bg-rose-50 border border-rose-100 rounded-2xl px-4 py-3 mt-4 mb-8">
                  <AlertCircle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-rose-700">
                    {activeTab === 'trash'
                      ? 'Warning: Permanent deletion cannot be reversed.'
                      : 'You can recover these jobs from the Trash tab later.'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setIsDeleteAllModalOpen(false)}
                    disabled={isDeletingAll}
                    className="flex-1 h-12 rounded-2xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 font-black text-sm transition-all disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteAllJobs}
                    disabled={isDeletingAll}
                    className="flex-1 h-12 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm transition-all shadow-lg shadow-rose-200 flex items-center justify-center gap-2 disabled:opacity-70"
                  >
                    {isDeletingAll ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Deleting...</>
                    ) : (
                      <><Trash2 className="h-4 w-4" /> {activeTab === 'trash' ? 'Delete Permanently' : 'Move to Trash'}</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '28px',
            right: '28px',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '14px 20px',
            borderRadius: '14px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
            fontFamily: 'inherit',
            fontSize: '14px',
            fontWeight: 600,
            color: toast.type === 'warning' ? '#92400e' : toast.type === 'error' ? '#7f1d1d' : '#14532d',
            background: toast.type === 'warning' ? '#fffbeb' : toast.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1.5px solid ${toast.type === 'warning' ? '#fcd34d' : toast.type === 'error' ? '#fca5a5' : '#86efac'}`,
            animation: 'slideInToast 0.35s cubic-bezier(.21,1.02,.73,1) both',
            minWidth: '300px',
            maxWidth: '420px',
          }}
        >
          <span style={{ fontSize: '20px', flexShrink: 0 }}>
            {toast.type === 'warning' ? '⚠️' : toast.type === 'error' ? '❌' : '✅'}
          </span>
          <span style={{ flex: 1 }}>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px', opacity: 0.5, padding: '0 0 0 8px', lineHeight: 1 }}
          >×</button>
        </div>
      )}
      <style>{`
        @keyframes slideInToast {
          from { opacity: 0; transform: translateY(24px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}

function Tooltip({ children, text }: { children: React.ReactNode, text: string }) {
  return (
    <div className="relative group">
      {children}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-gray-900 text-white text-[10px] font-bold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none">
        {text}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-gray-900" />
      </div>
    </div>
  );
}
