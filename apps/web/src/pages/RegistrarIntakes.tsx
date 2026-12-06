import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Search, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useCurrentUser } from "../auth/auth-hooks";
import { createIntake, fetchCourses, fetchIntakes, updateIntake } from "../lib/api";
import type { CreateIntakeInput, Intake, IntakeStatus, UpdateIntakeInput } from "@enc/contracts";

const statuses: Array<IntakeStatus | ""> = ["", "UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"];

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}
function dateInput(value: string) { return value ? new Date(value).toISOString().slice(0, 16) : ""; }
function utcISOString(value: string) {
  const [date, time] = value.split("T");
  return new Date(`${date}T${time}:00Z`).toISOString();
}

export function RegistrarIntakes() {
  const qc = useQueryClient();
  const { data: user } = useCurrentUser();
  const perms = user?.permissions ?? [];
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState<IntakeStatus | "">("");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{kind:"create"}|{kind:"edit"; intake:Intake}|null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => { const t=setTimeout(()=>setDebounced(search.trim()),300); return ()=>clearTimeout(t); }, [search]);
  const intakes = useQuery({ queryKey:["registrar","intakes",debounced,status,page], queryFn:()=>fetchIntakes({q:debounced||undefined,status:status||undefined,page,pageSize:25}), placeholderData:keepPreviousData });
  const courses = useQuery({ queryKey:["courses","registrar-promotional"], queryFn:()=>fetchCourses({page:1,pageSize:100,isPromotional:true}) });
  const save = useMutation({
    mutationFn: (input:{kind:"create";data:CreateIntakeInput}|{kind:"edit";id:string;data:UpdateIntakeInput}) => input.kind==="create"?createIntake(input.data):updateIntake(input.id,input.data),
    onSuccess: async()=>{ await qc.invalidateQueries({queryKey:["registrar"]}); setModal(null); setNotice("Intake saved."); },
  });

  if (intakes.isLoading) return <div className="space-y-3" aria-label="Loading intakes">{[0,1,2,3].map(i=><div key={i} className="panel-surface h-16 animate-pulse bg-slate-100"/>)}</div>;
  if (intakes.isError) return <div role="alert" className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">Unable to load intakes. <button onClick={()=>void intakes.refetch()} className="ml-2 font-semibold underline">Retry</button></div>;

  const data=intakes.data!;
  const totalPages=Math.max(1,Math.ceil(data.total/data.pageSize));
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm text-navy-600">Admissions and cohorts</p><h2 className="text-2xl font-semibold">Intakes</h2></div>
      {perms.includes("intake:create")?<button type="button" onClick={()=>setModal({kind:"create"})} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white"><Plus className="size-4"/>Create intake</button>:null}
    </div>
    {notice?<div role="status" className="border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</div>:null}
    <div className="panel-surface p-4">
      <div className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
        <label className="relative"><span className="sr-only">Search intakes</span><Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-navy-500"/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder="Search code or name" className="min-h-10 w-full border border-navy-300 bg-white pl-9 pr-3"/></label>
        <select value={status} onChange={e=>{setStatus(e.target.value as IntakeStatus|"");setPage(1)}} className="min-h-10 border border-navy-300 px-3"><option value="">All statuses</option>{statuses.slice(1).map(s=><option key={s} value={s}>{s}</option>)}</select>
        <button type="button" onClick={()=>{setSearch("");setStatus("");setPage(1)}} className="min-h-10 border border-navy-300 px-3 text-sm font-semibold">Reset</button>
      </div>
    </div>
    {data.items.length?<div className="panel-surface overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-navy-50 text-xs uppercase text-navy-600"><tr><th className="px-4 py-3">Intake</th><th className="px-4 py-3">Promotional course</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Enrolled</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-navy-100">{data.items.map(intake=><tr key={intake.id}><td className="px-4 py-4"><p className="font-semibold">{intake.code}</p><p className="text-navy-600">{intake.name}</p></td><td className="px-4 py-4">{intake.course.code}</td><td className="px-4 py-4 whitespace-nowrap">{formatDate(intake.startsAt)} — {formatDate(intake.endsAt)}</td><td className="px-4 py-4"><span className="border border-navy-200 bg-navy-50 px-2 py-1 text-xs font-semibold">{intake.status}</span></td><td className="px-4 py-4 tabular-nums">{intake.enrollmentCount}/{intake.capacity}</td><td className="px-4 py-4 text-right">{perms.includes("intake:update")?<button onClick={()=>setModal({kind:"edit",intake})} className="font-semibold text-navy-800 underline">Edit</button>:null}</td></tr>)}</tbody></table></div>:<div className="panel-surface px-5 py-12 text-center"><p className="font-semibold">No intakes found</p><button onClick={()=>{setSearch("");setStatus("")}} className="mt-3 text-sm font-semibold underline">Reset filters</button></div>}
    <div className="flex items-center justify-between"><span className="text-xs text-navy-600">{data.total} intakes</span><div className="flex gap-2"><button disabled={page<=1||intakes.isFetching} onClick={()=>setPage(p=>p-1)} className="min-h-9 border border-navy-300 px-3 disabled:opacity-40"><ChevronLeft className="size-4"/></button><span className="grid min-h-9 place-items-center px-2 text-xs">{page}/{totalPages}</span><button disabled={page>=totalPages||intakes.isFetching} onClick={()=>setPage(p=>p+1)} className="min-h-9 border border-navy-300 px-3 disabled:opacity-40"><ChevronRight className="size-4"/></button></div></div>
    {modal?<IntakeModal modal={modal} courses={courses.data?.items??[]} onClose={()=>setModal(null)} onSave={(input)=>save.mutate(input)} pending={save.isPending} error={save.isError?(save.error instanceof Error?save.error.message:"Save failed."):""}/>:null}
  </div>;
}

function IntakeModal({modal,courses,onClose,onSave,pending,error}:{modal:{kind:"create"}|{kind:"edit";intake:Intake};courses:Awaited<ReturnType<typeof fetchCourses>>["items"];onClose():void;onSave(input:{kind:"create";data:CreateIntakeInput}|{kind:"edit";id:string;data:UpdateIntakeInput}):void;pending:boolean;error:string}) {
  const editing=modal.kind==="edit"; const intake=editing?modal.intake:null;
  const [code,setCode]=useState(intake?.code??""); const [name,setName]=useState(intake?.name??""); const [courseId,setCourseId]=useState(intake?.course.id??""); const [starts,setStarts]=useState(dateInput(intake?.startsAt??"")); const [ends,setEnds]=useState(dateInput(intake?.endsAt??"")); const [capacity,setCapacity]=useState(String(intake?.capacity??25)); const [status,setStatus]=useState<IntakeStatus|"">(intake?.status==="ARCHIVED"?"":intake?.status??"");
  function submit(e:FormEvent){e.preventDefault(); if(!editing){onSave({kind:"create",data:{code,name,courseId,startsAt:utcISOString(starts),endsAt:utcISOString(ends),capacity:Number(capacity)}})}else{const data:UpdateIntakeInput={code,name,courseId,startsAt:utcISOString(starts),endsAt:utcISOString(ends),capacity:Number(capacity),status:(status==="UPCOMING"||status==="ACTIVE"||status==="COMPLETED")?status:undefined};onSave({kind:"edit",id:intake!.id,data})}}
  return <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div role="dialog" aria-modal="true" aria-labelledby="intake-modal-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto bg-white shadow-xl"><div className="flex items-center justify-between border-b border-navy-200 px-5 py-4"><h3 id="intake-modal-title" className="font-semibold">{editing?"Edit intake":"Create intake"}</h3><button aria-label="Close" onClick={onClose}><X className="size-5"/></button></div><form onSubmit={submit} className="space-y-4 p-5">
    <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Code<input required value={code} onChange={e=>setCode(e.target.value)} className="mt-1 min-h-10 w-full border border-navy-300 px-3"/></label><label className="text-sm font-medium">Name<input required value={name} onChange={e=>setName(e.target.value)} className="mt-1 min-h-10 w-full border border-navy-300 px-3"/></label></div>
    <label className="block text-sm font-medium">Promotional course<select required value={courseId} onChange={e=>setCourseId(e.target.value)} className="mt-1 min-h-10 w-full border border-navy-300 px-3"><option value="">Select promotional course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}</select></label>
    <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Starts at (GMT)<input required type="datetime-local" value={starts} onChange={e=>setStarts(e.target.value)} className="mt-1 min-h-10 w-full border border-navy-300 px-3"/></label><label className="text-sm font-medium">Ends at (GMT)<input required type="datetime-local" value={ends} onChange={e=>setEnds(e.target.value)} className="mt-1 min-h-10 w-full border border-navy-300 px-3"/></label></div>
    <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Capacity<input required type="number" min="1" value={capacity} onChange={e=>setCapacity(e.target.value)} className="mt-1 min-h-10 w-full border border-navy-300 px-3"/></label>{editing?<label className="text-sm font-medium">Status<select value={status} onChange={e=>setStatus(e.target.value as IntakeStatus|"")} className="mt-1 min-h-10 w-full border border-navy-300 px-3"><option value="">No status change</option><option value="UPCOMING">Upcoming</option><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option></select></label>:null}</div>
    {error?<div role="alert" className="border-l-4 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div>:null}
    <div className="flex justify-end gap-2 border-t border-navy-100 pt-4"><button type="button" onClick={onClose} className="min-h-10 border border-navy-300 px-4">Cancel</button><button disabled={pending} className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50">{pending?"Saving...":"Save"}</button></div>
  </form></div></div>;
}
