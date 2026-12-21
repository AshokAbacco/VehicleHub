import { Helmet } from 'react-helmet-async';
import { useSearchParams } from 'react-router-dom';
import { PlusCircle, Pencil } from 'lucide-react';
import { AdminAddVehicleForm } from '../../components/admin/AdminAddVehicleForm.jsx';

// /admin/dashboard/add-vehicle            -> new listing
// /admin/dashboard/add-vehicle?edit=<id>  -> same form, filled with that vehicle's details (Edit from All Vehicles)
export const AddVehiclePage = () => {
    const [searchParams] = useSearchParams();
    const editId = searchParams.get('edit');
    const isEdit = Boolean(editId);

    return (
        <div className="space-y-6">
            <Helmet><title>{isEdit ? 'Edit Vehicle' : 'Add Vehicle'} | Admin</title></Helmet>
            <div className="animate-fadeInUp">
                <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
                    {isEdit ? <Pencil size={22} className="text-[#001f3f]" /> : <PlusCircle size={22} className="text-[#001f3f]" />}
                    {isEdit ? 'Edit Vehicle' : 'Add Vehicle'}
                </h1>
                <p className="text-sm text-slate-500">
                    {isEdit
                        ? 'Update this listing\'s details and photos. Changes are saved directly to the existing vehicle.'
                        : 'Create a new listing directly — useful for onboarding sellers who need help, or adding platform-owned inventory.'}
                </p>
            </div>
            {/* key: switching between add and edit (or between two vehicles) starts with a fresh form */}
            <AdminAddVehicleForm key={editId || 'new'} vehicleId={editId} />
        </div>
    );
};