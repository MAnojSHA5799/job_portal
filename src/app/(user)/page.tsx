"use client";

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Button, Card } from '@/components/ui';
import {
  Search,
  MapPin,
  Briefcase,
  ArrowRight,
  Star,
  Coins,
  ChevronLeft,
  ChevronRight,
  Filter,
  Globe,
  Settings2,
  Languages,
  Wrench,
  Building2,
  Users,
  Clock,
  Newspaper,
  Layers
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import { ApplyButton } from '@/components/ApplyButton';
import { Banner } from '@/components/Banner';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getProxiedImageUrl, interleaveJobsByCompany } from '@/lib/utils';
import { SearchableSelect } from '@/components/SearchableSelect';

const BRANDS = [
  { name: 'Teleperformance', logo: 'https://logo.clearbit.com/teleperformance.com' },
  { name: 'Bajaj Allianz', logo: 'https://logo.clearbit.com/bajajallianz.com' },
  { name: 'Bigbasket', logo: 'https://logo.clearbit.com/bigbasket.com' },
  { name: 'Droom', logo: 'https://logo.clearbit.com/droom.in' },
  { name: 'Dunzo', logo: 'https://logo.clearbit.com/dunzo.com' },
];

const INDUSTRY_ICONS: Record<string, React.ReactNode> = {
  'Production': <Wrench className="w-8 h-8 text-amber-500" />,
  'IT': <Settings2 className="w-8 h-8 text-blue-500" />,
  'Sales': <Users className="w-8 h-8 text-emerald-500" />,
  'Marketing': <Globe className="w-8 h-8 text-purple-500" />,
  'Accounting': <Coins className="w-8 h-8 text-rose-500" />,
  'HR': <Languages className="w-8 h-8 text-indigo-500" />,
  'Quality': <Star className="w-8 h-8 text-yellow-500" />,
  'Maintenance': <Settings2 className="w-8 h-8 text-slate-500" />,
  'Store': <Building2 className="w-8 h-8 text-orange-500" />,
  'Accountant': <Coins className="w-8 h-8 text-red-500" />,
};

export default function HomePage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [selectedSalary, setSelectedSalary] = useState('');
  const [selectedExperience, setSelectedExperience] = useState('');
  const [selectedSkills, setSelectedSkills] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('');

  const [jobs, setJobs] = useState<any[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [dbCompanies, setDbCompanies] = useState<any[]>([]);
  const [popularCompanies, setPopularCompanies] = useState<any[]>([]);
  const [industries, setIndustries] = useState<any[]>([]);
  const [blogs, setBlogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [industryCounts, setIndustryCounts] = useState<Record<string, number>>({});
  const [companySuggestions, setCompanySuggestions] = useState<string[]>([]);
  const [showCompanySuggestions, setShowCompanySuggestions] = useState(false);

  // Mobile Slider State for Jobs
  const [jobPageIndex, setJobPageIndex] = useState(0);
  const jobsPerSlide = 4;

  const [industryPageIndex, setIndustryPageIndex] = useState(0);
  const industriesPerSlide = 4;
  const industriesScrollRef = useRef<HTMLDivElement>(null);

  const scrollIndustries = (direction: 'left' | 'right') => {
    if (industriesScrollRef.current) {
      const scrollAmount = 600;
      industriesScrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const [companyPageIndex, setCompanyPageIndex] = useState(0);
  const companiesPerSlide = 4;
  const companiesScrollRef = useRef<HTMLDivElement>(null);

  const scrollCompanies = (direction: 'left' | 'right') => {
    if (companiesScrollRef.current) {
      const scrollAmount = 600;
      companiesScrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const [blogPageIndex, setBlogPageIndex] = useState(0);
  const blogsPerSlide = 4;

  const buildFilterUrl = (overrides: Record<string, string> = {}) => {
    const params = new URLSearchParams();
    const q = overrides.q !== undefined ? overrides.q : searchQuery;
    const location = overrides.location !== undefined ? overrides.location : locationQuery;
    const category = overrides.category !== undefined ? overrides.category : selectedCategory;
    const type = overrides.type !== undefined ? overrides.type : selectedType;
    const salary = overrides.salary !== undefined ? overrides.salary : selectedSalary;
    const experience = overrides.experience !== undefined ? overrides.experience : selectedExperience;
    const skills = overrides.skills !== undefined ? overrides.skills : selectedSkills;
    const language = overrides.language !== undefined ? overrides.language : selectedLanguage;
    if (q) params.set('q', q);
    if (location) params.set('location', location);
    if (category) params.set('category', category);
    if (type) params.set('job_type', type);        // /jobs page reads 'job_type'
    if (salary) params.set('salary', salary);
    if (experience) params.set('experience_level', experience); // /jobs page reads 'experience_level'
    if (skills) params.set('skills', skills);
    if (language) params.set('language', language);
    return `/jobs?${params.toString()}`;
  };

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    router.push(buildFilterUrl());
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);

      // Fetch Jobs
      const { data, error } = await supabase
        .from('jobs')
        .select(`
          *,
          companies (
            id,
            name,
            logo_url,
            url_slug,
            industry
          )
        `)
        .eq('is_approved', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setJobs(interleaveJobsByCompany(data || []));
      setTotalJobs(data?.length || 0);

      // Fetch All Company Logos from DB
      const { data: compData } = await supabase
        .from('companies')
        .select('name, logo_url')
        .not('logo_url', 'is', null)
        .neq('logo_url', '')
        .order('name');

      const validCompanies = (compData || []).filter(
        (c: any) => c.logo_url && typeof c.logo_url === 'string' && c.logo_url.trim() !== ''
      );
      setDbCompanies(validCompanies);

      // Fetch Popular Companies (latest added companies)
      const { data: popCompData } = await supabase
        .from('companies')
        .select(`
          *,
          jobs(id, is_approved)
        `)
        .order('created_at', { ascending: false })
        .limit(20);

      setPopularCompanies(popCompData || []);

      // Fetch all unique company names for suggestions
      const { data: allCompNames } = await supabase
        .from('companies')
        .select('name')
        .order('name');

      if (allCompNames) {
        const uniqueNames = Array.from(new Set(allCompNames.map(c => c.name).filter(Boolean)));
        setCompanySuggestions(uniqueNames as string[]);
      }

      // Fetch Latest Blogs
      const { data: blogData } = await supabase
        .from('blogs')
        .select('*')
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(3);

      setBlogs(blogData || []);

      // Fetch Industries
      const { data: indData } = await supabase
        .from('industries')
        .select('*')
        .order('name');
      setIndustries(indData || []);

      // Process Category & Industry Counts separately
      const catCounts: Record<string, number> = {};
      const indCounts: Record<string, number> = {};

      data?.forEach(job => {
        // Count for job categories
        if (job.category) {
          catCounts[job.category] = (catCounts[job.category] || 0) + 1;
        }

        // Count for company industries
        const industry = job.companies?.industry;
        if (industry) {
          const cleanInd = industry.trim();
          indCounts[cleanInd] = (indCounts[cleanInd] || 0) + 1;
        }
      });
      setCategoryCounts(catCounts);
      setIndustryCounts(indCounts);

    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredJobs = useMemo(() => {
    return jobs.filter(job => {
      const companyName = job.companies?.name || '';
      const matchesSearch = job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        companyName.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesLocation = job.location?.toLowerCase().includes(locationQuery.toLowerCase());
      const matchesCategory = selectedCategory ? job.category === selectedCategory : true;
      const matchesType = selectedType ? job.job_type === selectedType : true;
      const matchesExperience = !selectedExperience || (() => {
        const expStr = (job.experience_level || job.experience || '').toLowerCase();
        if (expStr === selectedExperience.toLowerCase()) return true;

        if (selectedExperience === 'Fresher') {
          return expStr.includes('fresher') || expStr.includes('entry') || expStr.includes('intern') || expStr === '0' || expStr.includes('0 year');
        }

        const selectedNum = parseInt(selectedExperience, 10);
        if (!isNaN(selectedNum)) {
          const nums = expStr.match(/\d+/g);
          if (nums && nums.length > 0) {
            const parsedNums = nums.map((n: string) => parseInt(n, 10));
            if (selectedExperience.includes('+')) {
              return Math.max(...parsedNums) >= selectedNum;
            }
            if (parsedNums.length === 1) {
              return parsedNums[0] === selectedNum;
            }
            const min = Math.min(...parsedNums);
            const max = Math.max(...parsedNums);
            return selectedNum >= min && selectedNum <= max;
          }
          return expStr.includes(`${selectedNum}`);
        }

        return expStr.includes(selectedExperience.toLowerCase());
      })();

      // Salary filter logic (basic string check for now)
      const matchesSalary = selectedSalary ? (job.salary_range || '').includes(selectedSalary) : true;
      const matchesSkills = selectedSkills 
        ? ((job.description || '').toLowerCase().includes(selectedSkills.toLowerCase()) || (job.title || '').toLowerCase().includes(selectedSkills.toLowerCase()))
        : true;
      const matchesLanguage = selectedLanguage ? (job.description || '').toLowerCase().includes(selectedLanguage.toLowerCase()) : true;

      return matchesSearch && matchesLocation && matchesCategory && matchesType && matchesExperience && matchesSalary && matchesSkills && matchesLanguage;
    });
  }, [searchQuery, locationQuery, selectedCategory, selectedType, selectedExperience, selectedSalary, selectedSkills, selectedLanguage, jobs]);

  const shuffledJobs = useMemo(() => {
    return [...filteredJobs].sort(() => Math.random() - 0.5);
  }, [filteredJobs]);

  const shuffledPopularCompanies = useMemo(() => {
    return [...popularCompanies].sort(() => Math.random() - 0.5);
  }, [popularCompanies]);

  const popularCategories = useMemo(() => {
    // Basic types from job fields
    const baseTypes = [
      { title: 'Freshers', count: jobs.filter(j => j.experience?.toLowerCase().includes('fresher')).length, image: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=256&h=256&fit=crop' },
      { title: 'Work from home', count: jobs.filter(j => j.location?.toLowerCase().includes('remote')).length, image: 'https://images.unsplash.com/photo-1587560699334-cc4ff634909a?w=256&h=256&fit=crop' },
      { title: 'Full time', count: jobs.filter(j => j.type?.toLowerCase().includes('full')).length, image: 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?w=256&h=256&fit=crop' },
    ];

    // Dynamic categories from DB
    const dbCats = Object.entries(categoryCounts)
      .filter(([name]) => name !== 'General')
      .map(([name, count]) => ({
        title: name,
        count: count,
        image: `https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=256&h=256&fit=crop` // Default professional image
      }));

    return [...baseTypes, ...dbCats].sort((a, b) => b.count - a.count).slice(0, 6);
  }, [categoryCounts, jobs]);

  const categoryOptions = useMemo(() => {
    return Object.keys(categoryCounts)
      .sort()
      .map(cat => ({
        value: cat,
        label: cat,
        count: categoryCounts[cat]
      }));
  }, [categoryCounts]);

  const locationOptions = useMemo(() => {
    const popular = [
      { value: 'Delhi', label: 'Delhi NCR' },
      { value: 'Bangalore', label: 'Bangalore' },
      { value: 'Mumbai', label: 'Mumbai' },
      { value: 'Hyderabad', label: 'Hyderabad' },
      { value: 'Pune', label: 'Pune' },
      { value: 'Chennai', label: 'Chennai' },
      { value: 'Noida', label: 'Noida' },
      { value: 'Gurgaon', label: 'Gurgaon' },
      { value: 'Kolkata', label: 'Kolkata' },
      { value: 'Ahmedabad', label: 'Ahmedabad' },
      { value: 'Remote', label: 'Work From Home' },
    ];
    const dynamicLocs = new Set<string>();
    jobs.forEach(j => {
      if (j.location && typeof j.location === 'string') {
        const primary = j.location.split(',')[0].trim();
        if (primary && !popular.some(p => p.value.toLowerCase() === primary.toLowerCase())) {
          dynamicLocs.add(primary);
        }
      }
    });
    return [
      ...popular,
      ...Array.from(dynamicLocs).sort().map(loc => ({ value: loc, label: loc }))
    ];
  }, [jobs]);

  return (
    <div className="bg-white min-h-screen">
      {/* Hero Section */}
      <section className="relative pt-16 pb-12 bg-[#F8F9FE] z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-12">
            <div
              className="max-w-2xl text-left"
            >
              <span
                className="text-[#4f46e5] font-bold text-xs uppercase tracking-widest mb-4 block"
              >
                INDIA'S #1 JOB PLATFORM
              </span>
              <h1
                className="text-3xl md:text-5xl font-black text-gray-900 leading-tight mb-4 tracking-tight"
              >
                Your job search ends here
              </h1>
              <p
                className="text-gray-500 text-lg font-medium mb-10"
              >
                Discover {totalJobs.toLocaleString()}+ career opportunities
              </p>

              {/* Search UI matching image */}
              <div
                className="w-full space-y-6 relative z-30"
              >
                <div className="relative group max-w-4xl">
                  <div className="absolute inset-y-0 left-6 flex items-center pointer-events-none">
                    <Search className="h-5 w-5 text-gray-400 group-focus-within:text-primary transition-colors" />
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setShowCompanySuggestions(true);
                    }}
                    onFocus={() => setShowCompanySuggestions(true)}
                    onBlur={() => setTimeout(() => setShowCompanySuggestions(false), 200)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSearch();
                    }}
                    placeholder="Search Job Title or Company name..."
                    className="w-full h-16 pl-14 pr-32 bg-white rounded-full shadow-lg border-0 text-base font-medium focus:ring-2 focus:ring-primary/10 transition-all placeholder:text-gray-400"
                  />
                  <AnimatePresence>
                    {showCompanySuggestions && searchQuery && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute top-full left-0 right-0 mt-4 bg-white rounded-2xl border border-gray-100 shadow-2xl z-50 overflow-hidden"
                      >
                        {companySuggestions
                          .filter(name => name.toLowerCase().includes(searchQuery.toLowerCase()))
                          .slice(0, 5)
                          .map((name, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                setSearchQuery(name);
                                setShowCompanySuggestions(false);
                              }}
                              className="w-full px-6 py-4 text-left hover:bg-gray-50 text-sm font-bold text-gray-600 hover:text-primary transition-colors border-b border-gray-50 last:border-0 flex items-center gap-3"
                            >
                              <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center group-hover:bg-primary/10">
                                <Building2 className="h-4 w-4 text-gray-400 group-hover:text-primary" />
                              </div>
                              {name}
                            </button>
                          ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <div className="absolute right-2 inset-y-2">
                    <button
                      onClick={() => handleSearch()}
                      className="h-full px-8 bg-primary hover:bg-primary/90 rounded-full transition-all flex items-center justify-center text-white font-bold text-sm shadow-md active:scale-95"
                    >
                      Search
                    </button>
                  </div>
                </div>

                {/* Filter Pills Grid */}
                <div
                  className="grid grid-cols-2 md:flex md:flex-wrap gap-3 max-w-5xl relative z-30"
                >
                  {/* Job Category - Search & Select */}
                  <SearchableSelect
                    value={selectedCategory}
                    onChange={setSelectedCategory}
                    options={categoryOptions}
                    placeholder="📂 Job Category"
                    emptyLabel="📂 All Categories"
                    className="min-w-[160px] md:min-w-[185px]"
                  />

                  {/* Location - Search & Select */}
                  <SearchableSelect
                    value={locationQuery}
                    onChange={setLocationQuery}
                    options={locationOptions}
                    placeholder="🌍 Your Location"
                    emptyLabel="🌍 All Locations"
                    allowCustom={true}
                    className="min-w-[160px] md:min-w-[185px]"
                  />

                  {/* Experience */}
                  <div className="relative group">
                    <select
                      value={selectedExperience}
                      onChange={(e) => setSelectedExperience(e.target.value)}
                      className={`w-full appearance-none pl-6 pr-10 py-3 bg-white border rounded-full text-gray-700 font-bold text-sm hover:border-primary/20 hover:bg-gray-50/50 transition-all cursor-pointer focus:outline-none ${selectedExperience ? 'border-primary/40 bg-primary/5 text-primary' : 'border-gray-100'}`}
                    >
                      <option value="">⭐ Experience</option>
                      <option value="Fresher">Fresher</option>
                      <option value="1 yr">1 yr</option>
                      <option value="2 yrs">2 yrs</option>
                      <option value="3 yrs">3 yrs</option>
                      <option value="4 yrs">4 yrs</option>
                      <option value="5 yrs">5 yrs</option>
                      <option value="6 yrs">6 yrs</option>
                      <option value="7 yrs">7 yrs</option>
                      <option value="8 yrs">8 yrs</option>
                      <option value="9 yrs">9 yrs</option>
                      <option value="10 yrs">10 yrs</option>
                      <option value="11 yrs">11 yrs</option>
                      <option value="12 yrs">12 yrs</option>
                      <option value="13 yrs">13 yrs</option>
                      <option value="14 yrs">14 yrs</option>
                      <option value="15 yrs">15 yrs</option>
                      <option value="15+ yrs">15+ yrs</option>
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">▾</div>
                  </div>

                  {/* Employment Type */}
                  <div className="relative group">
                    <select
                      value={selectedType}
                      onChange={(e) => setSelectedType(e.target.value)}
                      className={`w-full appearance-none pl-6 pr-10 py-3 bg-white border rounded-full text-gray-700 font-bold text-sm hover:border-primary/20 hover:bg-gray-50/50 transition-all cursor-pointer focus:outline-none ${selectedType ? 'border-primary/40 bg-primary/5 text-primary' : 'border-gray-100'}`}
                    >
                      <option value="">💼 Employment Type</option>
                      <option value="Full-time">Full-time</option>
                      <option value="Part-time">Part-time</option>
                      <option value="Contract">Contract</option>
                      <option value="Internship">Internship</option>
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">▾</div>
                  </div>

                  {/* Skills */}
                  <div className="relative group">
                    <select
                      value={selectedSkills}
                      onChange={(e) => setSelectedSkills(e.target.value)}
                      className={`w-full appearance-none pl-6 pr-10 py-3 bg-white border rounded-full text-gray-700 font-bold text-sm hover:border-primary/20 hover:bg-gray-50/50 transition-all cursor-pointer focus:outline-none ${selectedSkills ? 'border-primary/40 bg-primary/5 text-primary' : 'border-gray-100'}`}
                    >
                      <option value="">🛠️ Skills</option>
                      {[
                        'React', 'Node', 'Python', 'Sales', 'Marketing', 'Design',
                        'Production', 'Quality', 'Maintenance', 'Store', 'HR',
                        'Accountant', 'Welding', 'Electrical', 'Mechanical',
                        'ITI', 'Diploma', 'Operator', 'Supervisor', 'Safety',
                        'Logistics', 'Packaging', 'Finance', 'Admin', 'Data Entry'
                      ].map((skill) => (
                        <option key={skill} value={skill}>{skill}</option>
                      ))}
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">▾</div>
                  </div>

                  {/* Salary */}
                  <div className="relative group">
                    <select
                      value={selectedSalary}
                      onChange={(e) => setSelectedSalary(e.target.value)}
                      className={`w-full appearance-none pl-6 pr-10 py-3 bg-white border rounded-full text-gray-700 font-bold text-sm hover:border-primary/20 hover:bg-gray-50/50 transition-all cursor-pointer focus:outline-none ${selectedSalary ? 'border-primary/40 bg-primary/5 text-primary' : 'border-gray-100'}`}
                    >
                      <option value="">💰 Minimum Salary</option>
                      <option value="10000">₹10k+</option>
                      <option value="25000">₹25k+</option>
                      <option value="50000">₹50k+</option>
                      <option value="100000">₹1L+</option>
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">▾</div>
                  </div>

                  {/* Search Jobs Button - shown when any filter is active */}
                  {(selectedCategory || locationQuery || selectedExperience || selectedType || selectedSalary || selectedSkills || selectedLanguage) && (
                    <>
                      <button
                        onClick={() => router.push(buildFilterUrl())}
                        className="px-6 py-3 bg-primary hover:bg-primary/90 text-white font-black text-xs uppercase tracking-widest rounded-full shadow-lg shadow-primary/25 hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-2"
                      >
                        🔍 Search Jobs
                      </button>
                      <button
                        onClick={() => {
                          setSelectedCategory('');
                          setLocationQuery('');
                          setSelectedExperience('');
                          setSelectedType('');
                          setSelectedSalary('');
                          setSelectedSkills('');
                          setSelectedLanguage('');
                        }}
                        className="px-4 py-3 text-xs font-black text-red-500 uppercase tracking-widest hover:bg-red-50 rounded-full transition-all"
                      >
                        ✕ Clear
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div
                className="space-y-6 relative z-10"
              >
                <div>
                  <p className="text-[10px] mt-3 font-bold text-gray-400 uppercase tracking-widest mb-3">Trusted by 1000+ enterprises and 7 lakh+ MSMEs for hiring</p>
                  <div className="relative overflow-hidden w-full h-16">
                    <div 
                      className="flex items-center gap-12 animate-infinite-scroll whitespace-nowrap absolute left-0 top-0 h-full hover:[animation-play-state:paused]"
                      style={{ animationDuration: `${Math.max(15, Math.round(dbCompanies.length * 0.75))}s` }}
                    >
                      {[...dbCompanies, ...dbCompanies].map((company, i) => (
                        <img
                          key={`${company.name}-${i}`}
                          src={getProxiedImageUrl(company.logo_url)}
                          alt={company.name}
                          className="h-8 w-auto max-w-[120px] object-contain inline-block shrink-0"
                          style={{ filter: 'none', opacity: 1 }}
                          onError={(e) => (e.target as HTMLImageElement).style.display = 'none'}
                        />
                      ))}
                      {dbCompanies.length === 0 && BRANDS.map(brand => (
                        <img
                          key={brand.name}
                          src={brand.logo}
                          alt={brand.name}
                          className="h-8 w-auto object-contain inline-block"
                          style={{ filter: 'none', opacity: 1 }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div
              className="hidden lg:block relative w-[500px]"
            >
              <img src="/assets/hero-3d.png" alt="Professional Growth" className="w-full relative z-10 rounded-[2.5rem] shadow-2xl" />
              <div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#4f46e5]/10 rounded-full blur-[100px] -z-0"
              ></div>
            </div>
          </div>
        </div>
      </section>

      {/* ATS Score Section - Compact Version */}
      <section className="bg-gray-50/50 py-8 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-3xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg shadow-gray-100 border border-gray-100">
            <div className="flex-1 text-center md:text-left">
              <h2 className="text-2xl md:text-3xl font-black text-gray-900 mb-2 tracking-tight">
                Check Your <span className="text-primary">ATS Score</span> For Free
              </h2>
              <p className="text-gray-500 text-sm font-medium max-w-xl">
                Upload your resume & instantly get your ATS score.
              </p>
            </div>
            <div className="shrink-0">
              <Link href="/ats-score">
                <button className="group px-8 py-4 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl shadow-xl shadow-primary/25 hover:scale-[1.02] active:scale-95 transition-all flex items-center gap-3 text-xs uppercase tracking-widest">
                  Upload Resume & Check Free
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Banner />


      {/* Recent Jobs Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-gray-50">
        <div
          className="flex items-center justify-between mb-12"
        >
          <div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">Recent Jobs</h2>
            <p className="text-gray-500 font-medium">Explore the latest opportunities across all categories</p>
          </div>
          <Link href="/jobs" className="hidden sm:block">
            <Button variant="ghost" className="text-primary font-bold">View all jobs <ArrowRight className="ml-2 w-4 h-4" /></Button>
          </Link>
        </div>

        {/* Desktop View (Original 3-column grid) */}
        <div className="hidden md:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          {loading ? (
            Array(9).fill(0).map((_, i) => (
              <div key={i} className="h-[220px] rounded-2xl bg-gray-50 animate-pulse"></div>
            ))
          ) : shuffledJobs.length > 0 ? (
            shuffledJobs
              .slice(0, 9) // Show 9 jobs
              .map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.url_slug || job.id}`}
                  target="_blank"
                  className="block h-full group/card"
                >
                  <Card className="p-6 rounded-2xl group-hover/card:shadow-2xl group-hover/card:-translate-y-1 transition-all border border-gray-100 bg-white h-full flex flex-col justify-between overflow-hidden relative">
                    <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover/card:opacity-100 transition-opacity" />

                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-white rounded-xl overflow-hidden border border-gray-100 p-2">
                          {job.companies?.logo_url ? (
                            <img src={getProxiedImageUrl(job.companies.logo_url)} alt={job.companies.name} className="w-full h-full object-contain" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-bold text-primary text-lg">
                              {(job.companies?.name || 'J').charAt(0)}
                            </div>
                          )}
                        </div>
                        <div className="px-3 py-1 rounded-full bg-green-50 text-green-700 text-[10px] font-bold uppercase tracking-tight border border-green-100">
                          {job.type || 'Full Time'}
                        </div>
                      </div>

                      <h3 className="text-lg font-bold text-gray-900 mb-1 group-hover/card:text-primary transition-colors line-clamp-1">
                        {job.title}
                      </h3>
                      <p className="text-sm font-semibold text-gray-500 mb-4">{job.companies?.name}</p>

                      <div className="space-y-2 mb-6">
                        <div className="flex items-center text-xs font-semibold text-gray-500">
                          <MapPin className="w-4 h-4 mr-2 text-gray-400" /> {job.location || 'India'}
                        </div>
                        <div className="flex items-center text-xs font-semibold text-gray-500">
                          <Coins className="w-4 h-4 mr-2 text-gray-400" /> {job.salary || 'Not disclosed'}
                        </div>
                        <div className="flex items-center text-xs font-semibold text-gray-500">
                          <Briefcase className="w-4 h-4 mr-2 text-gray-400" /> {job.experience || 'Fresher'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-gray-50 flex items-center justify-between gap-2 relative z-10">
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest shrink-0">
                        {new Date(job.created_at).toLocaleDateString()}
                      </span>
                      <Button className="h-9 px-6 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl shadow-lg shadow-primary/20 transition-all text-[10px] uppercase tracking-widest pointer-events-none">
                        Apply Now
                      </Button>
                    </div>
                  </Card>
                </Link>
              ))
          ) : (
            <div className="col-span-full py-20 text-center">
              <p className="text-gray-500 font-bold">No jobs found in your database.</p>
            </div>
          )}
        </div>

        {/* Mobile View Slider (2x2 Grid with pagination) */}
        <div className="md:hidden space-y-8">
          <div className="grid grid-cols-2 gap-4">
            {shuffledJobs
              .slice(jobPageIndex * jobsPerSlide, (jobPageIndex + 1) * jobsPerSlide)
              .map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.url_slug || job.id}`}
                  target="_blank"
                  className="block h-full"
                >
                  <Card className="p-4 rounded-3xl border border-gray-100 bg-white h-full flex flex-col justify-between shadow-sm">
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-3">
                        <div className="w-10 h-10 bg-white rounded-lg overflow-hidden border border-gray-50 p-2">
                          {job.companies?.logo_url ? (
                            <img src={getProxiedImageUrl(job.companies.logo_url)} alt={job.companies.name} className="w-full h-full object-contain" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-bold text-primary text-sm">
                              {(job.companies?.name || 'J').charAt(0)}
                            </div>
                          )}
                        </div>
                      </div>

                      <h3 className="text-[13px] font-bold text-gray-900 mb-1 line-clamp-1">
                        {job.title}
                      </h3>
                      <p className="text-[10px] font-semibold text-gray-400 mb-4 line-clamp-1 uppercase tracking-wider">{job.companies?.name}</p>

                      <div className="space-y-1.5 mb-4">
                        <div className="flex items-center text-[9px] font-bold text-gray-500 uppercase tracking-widest">
                          <MapPin className="w-3 h-3 mr-1.5 text-indigo-400" /> {job.location || 'India'}
                        </div>
                        <div className="flex items-center text-[9px] font-bold text-gray-500 uppercase tracking-widest">
                          <Coins className="w-3 h-3 mr-1.5 text-emerald-400" /> {job.salary || 'Not disclosed'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-50 flex items-center justify-between gap-1 relative z-10">
                      <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest shrink-0">
                        {new Date(job.created_at).toLocaleDateString()}
                      </span>
                      <Button className="h-8 px-3 bg-primary text-white font-bold rounded-lg text-[8px] uppercase tracking-widest pointer-events-none">
                        Apply
                      </Button>
                    </div>
                  </Card>
                </Link>
              ))}
          </div>

          {/* Slider Controls */}
          <div className="flex flex-col items-center gap-6">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setJobPageIndex(prev => Math.max(0, prev - 1))}
                disabled={jobPageIndex === 0}
                className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex gap-1.5">
                {Array.from({ length: Math.ceil(Math.min(shuffledJobs.length, 16) / jobsPerSlide) }).map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setJobPageIndex(i)}
                    className={`h-1.5 transition-all duration-300 rounded-full ${i === jobPageIndex ? 'w-6 bg-primary' : 'w-1.5 bg-gray-200'}`}
                  />
                ))}
              </div>
              <button
                onClick={() => setJobPageIndex(prev => Math.min(Math.ceil(Math.min(shuffledJobs.length, 16) / jobsPerSlide) - 1, prev + 1))}
                disabled={jobPageIndex >= Math.ceil(Math.min(shuffledJobs.length, 16) / jobsPerSlide) - 1}
                className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom See More Button */}
        {!loading && filteredJobs.length > 9 && (
          <div className="mt-12 text-center">
            <Link href="/jobs">
              <Button size="lg" className="px-12 h-14 bg-white border-2 border-primary/10 text-primary hover:bg-primary hover:text-white font-black rounded-2xl shadow-xl shadow-gray-100 transition-all group">
                See More Jobs
                <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-2 transition-transform" />
              </Button>
            </Link>
          </div>
        )}
      </section>

      {/* Top Industries Section */}
      <section className="bg-white py-10 border-t border-gray-50 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
            <div>
              <h2 className="text-3xl font-black text-gray-900 tracking-tight">Top <span className="text-primary italic">Industries</span></h2>
              <p className="text-gray-500 font-medium text-sm">Explore jobs by specialized industry sectors</p>
            </div>



            <div className="flex items-center gap-3">
              <Link href="/jobs" className="hidden md:block text-primary font-bold text-sm hover:underline mr-2">Browse All</Link>
              {/* <div className="hidden md:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollIndustries('left')}
                  className="w-10 h-10 rounded-full border border-gray-200 bg-white hover:bg-primary hover:text-white hover:border-primary text-gray-700 flex items-center justify-center transition-all shadow-sm active:scale-95 group"
                  aria-label="Scroll left"
                >
                  <ChevronLeft className="w-5 h-5 transition-transform group-hover:-translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollIndustries('right')}
                  className="w-10 h-10 rounded-full border border-gray-200 bg-white hover:bg-primary hover:text-white hover:border-primary text-gray-700 flex items-center justify-center transition-all shadow-sm active:scale-95 group"
                  aria-label="Scroll right"
                >
                  <ChevronRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div> */}
            </div>
          </div>

          {/* Desktop View with Floating Side Arrow Buttons and Smooth Scroll */}
          <div className="relative group/slider hidden md:block">
            {/* Left Floating Arrow */}
            <button
              type="button"
              onClick={() => scrollIndustries('left')}
              className="absolute -left-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 backdrop-blur-sm border border-gray-200/80 shadow-lg text-gray-700 hover:text-white hover:bg-primary hover:border-primary flex items-center justify-center transition-all opacity-0 group-hover/slider:opacity-100 hover:scale-110 active:scale-95"
              aria-label="Scroll left"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            {/* Scrollable Container */}
            <div
              ref={industriesScrollRef}
              className="flex gap-4 overflow-x-auto pb-6 scrollbar-hide no-scrollbar scroll-smooth snap-x"
            >
              {industries.map((industry) => (
                <Link key={industry.id} href={`/industry/${encodeURIComponent(industry.name)}`} className="snap-start shrink-0">
                  <div className="w-[180px] h-[200px] bg-white rounded-3xl border border-gray-100 flex flex-col items-center justify-center p-6 shadow-sm transition-all text-center relative overflow-hidden group">
                    <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-4 overflow-hidden p-3 relative z-10 transition-transform group-hover:scale-110">
                      {industry.logo_url ? (
                        <img src={getProxiedImageUrl(industry.logo_url)} alt={industry.name} className="w-full h-full object-contain" />
                      ) : INDUSTRY_ICONS[industry.name] ? (
                        INDUSTRY_ICONS[industry.name]
                      ) : (
                        <Layers className="w-8 h-8 text-gray-400" />
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 mb-1 line-clamp-1 relative z-10">{industry.name}</h3>
                    <p className="text-xs font-black text-primary/60 uppercase tracking-widest relative z-10">{industryCounts[industry.name.trim()] || 0} Jobs</p>
                  </div>
                </Link>
              ))}
            </div>

            {/* Right Floating Arrow */}
            <button
              type="button"
              onClick={() => scrollIndustries('right')}
              className="absolute -right-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 backdrop-blur-sm border border-gray-200/80 shadow-lg text-gray-700 hover:text-white hover:bg-primary hover:border-primary flex items-center justify-center transition-all opacity-0 group-hover/slider:opacity-100 hover:scale-110 active:scale-95"
              aria-label="Scroll right"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Mobile View Slider (2x2 Grid) */}
          <div className="md:hidden space-y-8">
            <div className="grid grid-cols-2 gap-4">
              {industries
                .slice(industryPageIndex * industriesPerSlide, (industryPageIndex + 1) * industriesPerSlide)
                .map((industry) => (
                  <Link key={industry.id} href={`/industry/${encodeURIComponent(industry.name)}`}>
                    <div className="bg-white rounded-[2rem] border border-gray-100 flex flex-col items-center justify-center p-6 shadow-sm text-center relative overflow-hidden">
                      <div className="w-14 h-14 bg-gray-50 rounded-2xl flex items-center justify-center mb-4 overflow-hidden p-3">
                        {industry.logo_url ? (
                          <img src={getProxiedImageUrl(industry.logo_url)} alt={industry.name} className="w-full h-full object-contain" />
                        ) : INDUSTRY_ICONS[industry.name] ? (
                          INDUSTRY_ICONS[industry.name]
                        ) : (
                          <Layers className="w-6 h-6 text-gray-400" />
                        )}
                      </div>
                      <h3 className="text-[13px] font-bold text-gray-900 mb-1 line-clamp-1">{industry.name}</h3>
                      <p className="text-[10px] font-black text-primary/60 uppercase tracking-widest">{industryCounts[industry.name.trim()] || 0} Jobs</p>
                    </div>
                  </Link>
                ))}
            </div>

            {/* Pagination & Controls */}
            <div className="flex flex-col items-center gap-6">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setIndustryPageIndex(prev => Math.max(0, prev - 1))}
                  disabled={industryPageIndex === 0}
                  className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex gap-1.5">
                  {Array.from({ length: Math.ceil(industries.length / industriesPerSlide) }).map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setIndustryPageIndex(i)}
                      className={`h-1.5 transition-all duration-300 rounded-full ${i === industryPageIndex ? 'w-6 bg-primary' : 'w-1.5 bg-gray-200'}`}
                    />
                  ))}
                </div>
                <button
                  onClick={() => setIndustryPageIndex(prev => Math.min(Math.ceil(industries.length / industriesPerSlide) - 1, prev + 1))}
                  disabled={industryPageIndex >= Math.ceil(industries.length / industriesPerSlide) - 1}
                  className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>


      {/* Popular Companies Section - Minimalist Image-Based Design */}
      <section className="bg-white py-10 border-t border-gray-50 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
            <div>
              <h2 className="text-3xl font-black text-gray-900 tracking-tight">Popular <span className="text-primary italic">Companies</span></h2>
              <p className="text-gray-500 font-medium text-sm">Top hiring partners and industry leaders</p>
            </div>
            {/* <div className="flex items-center gap-3">
              <Link href="/companies" className="hidden md:block text-primary font-bold text-sm hover:underline mr-2">View All</Link>
              <div className="hidden md:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollCompanies('left')}
                  className="w-10 h-10 rounded-full border border-gray-200 bg-white hover:bg-primary hover:text-white hover:border-primary text-gray-700 flex items-center justify-center transition-all shadow-sm active:scale-95 group"
                  aria-label="Scroll left"
                >
                  <ChevronLeft className="w-5 h-5 transition-transform group-hover:-translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCompanies('right')}
                  className="w-10 h-10 rounded-full border border-gray-200 bg-white hover:bg-primary hover:text-white hover:border-primary text-gray-700 flex items-center justify-center transition-all shadow-sm active:scale-95 group"
                  aria-label="Scroll right"
                >
                  <ChevronRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
            </div> */}
          </div>

          {/* Desktop View with Floating Side Arrow Buttons and Smooth Scroll */}
          <div className="relative group/slider hidden md:block">
            {/* Left Floating Arrow */}
            <button
              type="button"
              onClick={() => scrollCompanies('left')}
              className="absolute -left-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 backdrop-blur-sm border border-gray-200/80 shadow-lg text-gray-700 hover:text-white hover:bg-primary hover:border-primary flex items-center justify-center transition-all opacity-0 group-hover/slider:opacity-100 hover:scale-110 active:scale-95"
              aria-label="Scroll left"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            {/* Scrollable Container */}
            <div
              ref={companiesScrollRef}
              className="flex gap-4 overflow-x-auto pb-6 scrollbar-hide no-scrollbar scroll-smooth snap-x"
            >
              {shuffledPopularCompanies.map((company, index) => (
                <Link key={company.id} href={`/company/${company.url_slug || company.id}`} target="_blank" className="snap-start shrink-0">
                  <div
                    className="w-[180px] h-[200px] bg-white rounded-3xl border border-gray-100 flex flex-col items-center justify-center p-6 shadow-sm transition-all text-center relative overflow-hidden group"
                  >
                    <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mb-4 overflow-hidden p-3 relative z-10 transition-transform group-hover:scale-110">
                      {company.logo_url ? (
                        <img src={getProxiedImageUrl(company.logo_url)} alt={company.name} className="w-full h-full object-contain" />
                      ) : (
                        <div className="text-emerald-600 font-bold text-xl">{company.name[0]}</div>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 mb-1 line-clamp-1 relative z-10">{company.name}</h3>
                    <p className="text-xs font-black text-primary/60 uppercase tracking-widest relative z-10">{company.jobs?.filter((j: any) => j.is_approved)?.length || 0} Jobs</p>
                  </div>
                </Link>
              ))}
            </div>

            {/* Right Floating Arrow */}
            <button
              type="button"
              onClick={() => scrollCompanies('right')}
              className="absolute -right-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 backdrop-blur-sm border border-gray-200/80 shadow-lg text-gray-700 hover:text-white hover:bg-primary hover:border-primary flex items-center justify-center transition-all opacity-0 group-hover/slider:opacity-100 hover:scale-110 active:scale-95"
              aria-label="Scroll right"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Mobile View Slider (2x2 Grid) */}
          <div className="md:hidden space-y-8">
            <div className="grid grid-cols-2 gap-4">
              {shuffledPopularCompanies
                .slice(companyPageIndex * companiesPerSlide, (companyPageIndex + 1) * companiesPerSlide)
                .map((company) => (
                  <Link key={company.id} href={`/company/${company.url_slug || company.id}`} target="_blank">
                    <div className="bg-white rounded-[2rem] border border-gray-100 flex flex-col items-center justify-center p-6 shadow-sm text-center relative overflow-hidden h-full">
                      <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                      <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mb-4 overflow-hidden p-3 relative z-10">
                        {company.logo_url ? (
                          <img src={getProxiedImageUrl(company.logo_url)} alt={company.name} className="w-full h-full object-contain" />
                        ) : (
                          <div className="text-emerald-600 font-bold text-lg">{company.name[0]}</div>
                        )}
                      </div>
                      <h3 className="text-[13px] font-bold text-gray-900 mb-1 line-clamp-1 relative z-10">{company.name}</h3>
                      <p className="text-[10px] font-black text-primary/60 uppercase tracking-widest relative z-10">{company.jobs?.filter((j: any) => j.is_approved)?.length || 0} Jobs</p>
                    </div>
                  </Link>
                ))}
            </div>

            {/* Pagination & Controls */}
            <div className="flex flex-col items-center gap-6">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setCompanyPageIndex(prev => Math.max(0, prev - 1))}
                  disabled={companyPageIndex === 0}
                  className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex gap-1.5">
                  {Array.from({ length: Math.ceil(shuffledPopularCompanies.length / companiesPerSlide) }).map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setCompanyPageIndex(i)}
                      className={`h-1.5 transition-all duration-300 rounded-full ${i === companyPageIndex ? 'w-6 bg-primary' : 'w-1.5 bg-gray-200'}`}
                    />
                  ))}
                </div>
                <button
                  onClick={() => setCompanyPageIndex(prev => Math.min(Math.ceil(shuffledPopularCompanies.length / companiesPerSlide) - 1, prev + 1))}
                  disabled={companyPageIndex >= Math.ceil(shuffledPopularCompanies.length / companiesPerSlide) - 1}
                  className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      {/* Blog Section */}
      <section className="bg-gray-50 py-10 border-t border-gray-50 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <h2 className="text-4xl font-black text-gray-900 tracking-tight">Expert <span className="text-primary italic">Insights</span></h2>
              <p className="text-gray-500 mt-3 font-medium text-lg">Tips, trends, and career advice from our expert team</p>
            </div>
            <Link href="/blog" className="hidden md:block">
              <Button size="lg" className="bg-white border-2 border-primary/10 text-primary hover:bg-primary hover:text-white font-black rounded-2xl shadow-xl shadow-gray-100 transition-all group px-8 h-12 text-sm">
                See All Articles
                <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
          </div>

          {/* Desktop View (Original 3-column grid) */}
          <div className="hidden md:grid grid-cols-1 md:grid-cols-3 gap-8">
            {blogs.map((post) => (
              <Link
                key={post.id}
                href={`/blog/${post.slug || post.id}`}
                target="_blank"
                className="block h-full group"
              >
                <div
                  className="bg-white rounded-[32px] overflow-hidden border border-gray-100 shadow-sm hover:shadow-2xl hover:shadow-primary/5 transition-all flex flex-col h-full"
                >
                  <div className="h-60 bg-gray-100 relative overflow-hidden">
                    {post.image_url ? (
                      <img src={post.image_url} alt={post.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/5 to-primary/10">
                        <Newspaper className="w-12 h-12 text-primary/20" />
                      </div>
                    )}
                    <div className="absolute top-4 left-4">
                      <span className="px-3 py-1 rounded-full bg-white/90 backdrop-blur-md text-primary text-[10px] font-black uppercase tracking-widest border border-primary/10">
                        {post.category}
                      </span>
                    </div>
                  </div>
                  <div className="p-8 flex flex-col flex-1">
                    <div className="flex items-center gap-4 text-[10px] font-black text-gray-400 uppercase tracking-widest mb-4">
                      <span className="flex items-center gap-1.5"><Clock className="h-3 w-3" /> {new Date(post.created_at).toLocaleDateString()}</span>
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4 group-hover:text-primary transition-colors line-clamp-2 leading-tight">
                      {post.title}
                    </h3>
                    <div className="mt-auto">
                      <Button variant="ghost" className="text-primary font-black text-xs uppercase tracking-widest px-0 hover:bg-transparent group/btn pointer-events-none">
                        Read More <ArrowRight className="h-4 w-4 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Mobile View Slider (2x2 Grid) */}
          <div className="md:hidden space-y-8">
            <div className="grid grid-cols-2 gap-4">
              {blogs
                .slice(blogPageIndex * blogsPerSlide, (blogPageIndex + 1) * blogsPerSlide)
                .map((post) => (
                  <Link
                    key={post.id}
                    href={`/blog/${post.slug || post.id}`}
                    target="_blank"
                    className="block h-full group"
                  >
                    <div
                      className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm flex flex-col h-full hover:shadow-lg transition-shadow"
                    >
                      <div className="h-32 bg-gray-100 relative overflow-hidden">
                        {post.image_url ? (
                          <img src={post.image_url} alt={post.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gray-50">
                            <Newspaper className="w-8 h-8 text-gray-200" />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex flex-col flex-1">
                        <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest mb-2">
                          {post.category}
                        </div>
                        <h3 className="text-[12px] font-bold text-gray-900 mb-4 line-clamp-2 leading-tight group-hover:text-primary transition-colors">
                          {post.title}
                        </h3>
                        <div className="mt-auto">
                          <span className="text-primary font-bold text-[10px] uppercase tracking-widest flex items-center">
                            Read <ArrowRight className="h-3 w-3 ml-1 group-hover:translate-x-1 transition-transform" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
            </div>

            {/* Pagination & Controls */}
            <div className="flex flex-col items-center gap-6">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setBlogPageIndex(prev => Math.max(0, prev - 1))}
                  disabled={blogPageIndex === 0}
                  className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex gap-1.5">
                  {Array.from({ length: Math.ceil(blogs.length / blogsPerSlide) }).map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setBlogPageIndex(i)}
                      className={`h-1.5 transition-all duration-300 rounded-full ${i === blogPageIndex ? 'w-6 bg-primary' : 'w-1.5 bg-gray-200'}`}
                    />
                  ))}
                </div>
                <button
                  onClick={() => setBlogPageIndex(prev => Math.min(Math.ceil(blogs.length / blogsPerSlide) - 1, prev + 1))}
                  disabled={blogPageIndex >= Math.ceil(blogs.length / blogsPerSlide) - 1}
                  className="w-10 h-10 rounded-xl border border-gray-100 flex items-center justify-center text-gray-400 hover:text-primary disabled:opacity-30 transition-all"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
