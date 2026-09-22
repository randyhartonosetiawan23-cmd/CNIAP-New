// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import { Link } from 'react-router';
import { FileQuestion, Home } from '@/lib/icons';

export default function NotFound() {
 return (
 <div className="min-h-screen flex items-center justify-center bg-[#09090b] text-slate-200 font-sans">
 <div className="text-center space-y-6">
 <div className="inline-flex items-center justify-center w-20 h-20 bg-[rgba(2,6,23,0.5)] rounded-full mb-4 ring-1 ring-[rgba(255,255,255,0.1)]">
 <FileQuestion className="w-10 h-10 text-slate-400" />
 </div>

 <div className="space-y-2">
 <h2 className="text-3xl font-bold tracking-tight text-white">Page Not Found</h2>
 <p className="text-slate-400 text-sm max-w-xs mx-auto">
 The page you are looking for does not exist or has been moved.
 </p>
 </div>

 <Link
 to="/dashboard"
 className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-lg transition-colors text-sm"
 >
 <Home className="w-4 h-4" />
 <span>Return Home</span>
 </Link>
 </div>
 </div>
 );
}
