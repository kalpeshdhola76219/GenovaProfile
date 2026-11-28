import React, { useState } from 'react';
import { DocumentData, EducationItem } from '../../types/document';
import { PhotoUploader } from '../common/PhotoUploader';
import { User, Users, Heart, GraduationCap, Phone, Sparkles, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import {
  BIODATA_LIMITS,
  BiodataLimitKey,
  countChars,
  sliceBiodataField,
} from '../../templates/biodata/biodataFields';

interface BiodataFormProps {
  data: DocumentData;
  onChange: (updated: DocumentData) => void;
}

const STANDARD_RELIGIONS = [
  'Hindu',
  'Jain',
  'Sikh',
  'Muslim',
  'Christian',
  'Buddhist',
  'Parsi',
] as const;

/**
 * Enforces the character limit on typing/pasting while preserving existing
 * over-limit saved values so users can shorten them without silent data loss.
 */
function enforceLimitOnChange(
  rawValue: string,
  currentValue: string,
  limitKey: BiodataLimitKey
): string {
  const limit = BIODATA_LIMITS[limitKey];
  const prevLen = countChars(currentValue);
  const nextLen = countChars(rawValue);

  if (prevLen > limit) {
    // Allow shortening/editing downward; prevent growing beyond current over-limit length
    if (nextLen < prevLen) return rawValue;
    return currentValue;
  }

  if (nextLen <= limit) return rawValue;
  return sliceBiodataField(rawValue, limitKey);
}

interface FieldCounterProps {
  value?: string | null;
  limitKey: BiodataLimitKey;
  leftLabel?: string;
}

const FieldCounter: React.FC<FieldCounterProps> = ({ value, limitKey, leftLabel }) => {
  const limit = BIODATA_LIMITS[limitKey];
  const count = countChars(value);
  const isOverLimit = count > limit;
  const isAtLimit = count >= limit;
  const isNearLimit = !isAtLimit && count >= limit * 0.9;

  const colorClass = isAtLimit
    ? 'text-rose-600 font-semibold'
    : isNearLimit
      ? 'text-amber-600 font-medium'
      : 'text-slate-400';

  return (
    <div className={`mt-1 flex items-center justify-between gap-2 text-[10px] ${colorClass}`}>
      <span className="truncate">
        {isOverLimit ? 'Too long — shorten it' : (leftLabel || '')}
      </span>
      <span className="shrink-0 tabular-nums">
        {count}/{limit}
      </span>
    </div>
  );
};

function getInputBorderClass(value: string | undefined | null, limitKey: BiodataLimitKey): string {
  return countChars(value) > BIODATA_LIMITS[limitKey]
    ? 'border-rose-400 focus:ring-rose-500'
    : 'border-slate-300 focus:ring-indigo-500';
}

export const BiodataForm: React.FC<BiodataFormProps> = ({ data, onChange }) => {
  const [activeTab, setActiveTab] = useState<'personal' | 'astrology' | 'family' | 'career' | 'expectations' | 'contact'>('personal');
  const [notification, setNotification] = useState<string | null>(null);
  const [religionOtherSelected, setReligionOtherSelected] = useState(false);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const updatePersonal = (field: string, value: any) => {
    onChange({
      ...data,
      personal: { ...data.personal, [field]: value },
    });
  };

  const updatePersonalLimited = (field: keyof DocumentData['personal'], limitKey: BiodataLimitKey, rawValue: string) => {
    const currentVal = typeof data.personal?.[field] === 'string' ? (data.personal[field] as string) : '';
    updatePersonal(field, enforceLimitOnChange(rawValue, currentVal, limitKey));
  };

  const updateFamily = (field: string, value: any) => {
    onChange({
      ...data,
      family: { ...data.family, [field]: value },
    });
  };

  const updateFamilyLimited = (field: keyof DocumentData['family'], limitKey: BiodataLimitKey, rawValue: string) => {
    const currentVal = typeof data.family?.[field] === 'string' ? (data.family[field] as string) : '';
    updateFamily(field, enforceLimitOnChange(rawValue, currentVal, limitKey));
  };

  const updateMarriage = (field: string, value: any) => {
    onChange({
      ...data,
      marriage: { ...data.marriage, [field]: value },
    });
  };

  const updateMarriageLimited = (field: keyof DocumentData['marriage'], limitKey: BiodataLimitKey, rawValue: string) => {
    const currentVal = typeof data.marriage?.[field] === 'string' ? (data.marriage[field] as string) : '';
    updateMarriage(field, enforceLimitOnChange(rawValue, currentVal, limitKey));
  };

  const updateContact = (field: string, value: any) => {
    onChange({
      ...data,
      contact: { ...data.contact, [field]: value },
    });
  };

  const updateContactLimited = (field: keyof DocumentData['contact'], limitKey: BiodataLimitKey, rawValue: string) => {
    const currentVal = typeof data.contact?.[field] === 'string' ? (data.contact[field] as string) : '';
    updateContact(field, enforceLimitOnChange(rawValue, currentVal, limitKey));
  };

  const currentReligion = data.personal?.religion ?? '';
  const isCustomReligion =
    currentReligion !== '' &&
    !STANDARD_RELIGIONS.includes(currentReligion as (typeof STANDARD_RELIGIONS)[number]);
  const religionSelectValue = religionOtherSelected || isCustomReligion ? 'Other' : currentReligion;

  const existingAdditionalMembers = Array.isArray(data.family?.additionalMembers)
    ? data.family.additionalMembers
    : [];
  const customDetailRelation = existingAdditionalMembers[0]?.relation ?? '';
  const customDetailName = existingAdditionalMembers[0]?.name ?? '';

  const updateCustomFamilyDetail = (field: 'relation' | 'name', rawValue: string) => {
    const currentFirst = existingAdditionalMembers[0];
    const rest = existingAdditionalMembers.slice(1);
    const currentRelation = currentFirst?.relation ?? '';
    const currentName = currentFirst?.name ?? '';

    const nextRelation =
      field === 'relation'
        ? enforceLimitOnChange(rawValue, currentRelation, 'family.additionalMembers.relation')
        : currentRelation;
    const nextName =
      field === 'name'
        ? enforceLimitOnChange(rawValue, currentName, 'family.additionalMembers.name')
        : currentName;

    if (nextRelation === '' && nextName === '') {
      updateFamily('additionalMembers', rest);
      return;
    }

    const updatedFirst = {
      id: currentFirst?.id || 'custom_1',
      relation: nextRelation,
      name: nextName,
      occupation: '',
    };
    updateFamily('additionalMembers', [updatedFirst, ...rest]);
  };

  const trimCustomFamilyDetailOnBlur = () => {
    const currentFirst = existingAdditionalMembers[0];
    if (!currentFirst) return;
    const rest = existingAdditionalMembers.slice(1);
    const trimmedRelation = (currentFirst.relation ?? '').trim();
    const trimmedName = (currentFirst.name ?? '').trim();

    if (trimmedRelation === '' && trimmedName === '') {
      updateFamily('additionalMembers', rest);
      return;
    }

    if (trimmedRelation !== currentFirst.relation || trimmedName !== currentFirst.name) {
      updateFamily('additionalMembers', [
        {
          id: currentFirst.id || 'custom_1',
          relation: trimmedRelation,
          name: trimmedName,
          occupation: '',
        },
        ...rest,
      ]);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-xs">
      {/* Tab Navigation */}
      <div className="flex border-b border-slate-200 bg-slate-50/75 overflow-x-auto p-1.5 gap-1">
        {[
          { id: 'personal', label: 'Personal', icon: User },
          { id: 'astrology', label: 'Horoscope / Kundali', icon: Sparkles },
          { id: 'career', label: 'Education & Work', icon: GraduationCap },
          { id: 'family', label: 'Family Details', icon: Users },
          { id: 'expectations', label: 'About & Expectations', icon: Heart },
          { id: 'contact', label: 'Contact', icon: Phone },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-medium cursor-pointer transition-all shrink-0 ${
                isActive
                  ? 'bg-white text-indigo-700 shadow-sm border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {notification && (
        <div className="m-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      <div className="p-5 space-y-4">
        {/* TAB 1: Personal Details */}
        {activeTab === 'personal' && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-800 text-sm border-b pb-2">Basic Personal Profile</h4>

            <div>
              <PhotoUploader
                currentPhoto={data.personal?.profilePhoto}
                onPhotoChange={(url) => updatePersonal('profilePhoto', url)}
                onRemovePhoto={() => updatePersonal('profilePhoto', undefined)}
                label="Profile Photograph"
                aspectRatio="3:4"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.fullName']}
                  value={data.personal?.fullName ?? ''}
                  onChange={(e) => updatePersonalLimited('fullName', 'personal.fullName', e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.fullName, 'personal.fullName')}`}
                />
                <FieldCounter value={data.personal?.fullName} limitKey="personal.fullName" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={data.personal?.dateOfBirth ?? ''}
                  onChange={(e) => updatePersonal('dateOfBirth', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Gender</label>
                <select
                  value={data.personal?.gender ?? ''}
                  onChange={(e) => updatePersonal('gender', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Height</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.height']}
                  value={data.personal?.height ?? ''}
                  onChange={(e) => updatePersonalLimited('height', 'personal.height', e.target.value)}
                  placeholder="e.g. 5' 10&quot; (178cm)"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.height, 'personal.height')}`}
                />
                <FieldCounter value={data.personal?.height} limitKey="personal.height" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Weight</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.weight']}
                  value={data.personal?.weight ?? ''}
                  onChange={(e) => updatePersonalLimited('weight', 'personal.weight', e.target.value)}
                  placeholder="e.g. 68 kg"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.weight, 'personal.weight')}`}
                />
                <FieldCounter value={data.personal?.weight} limitKey="personal.weight" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Blood Group</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.bloodGroup']}
                  value={data.personal?.bloodGroup ?? ''}
                  onChange={(e) => updatePersonalLimited('bloodGroup', 'personal.bloodGroup', e.target.value)}
                  placeholder="e.g. B+"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.bloodGroup, 'personal.bloodGroup')}`}
                />
                <FieldCounter value={data.personal?.bloodGroup} limitKey="personal.bloodGroup" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Complexion</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.complexion']}
                  value={data.personal?.complexion ?? ''}
                  onChange={(e) => updatePersonalLimited('complexion', 'personal.complexion', e.target.value)}
                  placeholder="e.g. Fair"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.complexion, 'personal.complexion')}`}
                />
                <FieldCounter value={data.personal?.complexion} limitKey="personal.complexion" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Mother Tongue</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.motherTongue']}
                  value={data.personal?.motherTongue ?? ''}
                  onChange={(e) => updatePersonalLimited('motherTongue', 'personal.motherTongue', e.target.value)}
                  placeholder="e.g. Hindi, Gujarati"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.motherTongue, 'personal.motherTongue')}`}
                />
                <FieldCounter value={data.personal?.motherTongue} limitKey="personal.motherTongue" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Religion</label>
                <select
                  value={religionSelectValue}
                  onChange={(e) => {
                    const selected = e.target.value;
                    if (selected === 'Other') {
                      setReligionOtherSelected(true);
                      if (
                        currentReligion === '' ||
                        STANDARD_RELIGIONS.includes(
                          currentReligion as (typeof STANDARD_RELIGIONS)[number]
                        )
                      ) {
                        updatePersonal('religion', '');
                      }
                    } else {
                      setReligionOtherSelected(false);
                      updatePersonal('religion', selected);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select religion</option>
                  {STANDARD_RELIGIONS.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </select>
                {religionSelectValue === 'Other' && (
                  <div className="mt-2">
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['personal.religion']}
                      value={currentReligion}
                      onChange={(e) => updatePersonalLimited('religion', 'personal.religion', e.target.value)}
                      placeholder="Enter religion"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(currentReligion, 'personal.religion')}`}
                    />
                    <FieldCounter value={currentReligion} limitKey="personal.religion" />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Caste & Sub-Caste</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['personal.caste']}
                      value={data.personal?.caste ?? ''}
                      onChange={(e) => updatePersonalLimited('caste', 'personal.caste', e.target.value)}
                      placeholder="Caste"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.caste, 'personal.caste')}`}
                    />
                    <FieldCounter value={data.personal?.caste} limitKey="personal.caste" />
                  </div>
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['personal.subCaste']}
                      value={data.personal?.subCaste ?? ''}
                      onChange={(e) => updatePersonalLimited('subCaste', 'personal.subCaste', e.target.value)}
                      placeholder="Sub-Caste"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.subCaste, 'personal.subCaste')}`}
                    />
                    <FieldCounter value={data.personal?.subCaste} limitKey="personal.subCaste" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Marital Status</label>
                <select
                  value={data.personal?.maritalStatus ?? ''}
                  onChange={(e) => updatePersonal('maritalStatus', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select marital status</option>
                  <option value="Never Married">Never Married</option>
                  <option value="Awaiting Divorce">Awaiting Divorce</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Diet</label>
                <select
                  value={data.personal?.diet ?? ''}
                  onChange={(e) => updatePersonal('diet', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select diet</option>
                  <option value="Vegetarian">Vegetarian</option>
                  <option value="Non-Vegetarian">Non-Vegetarian</option>
                  <option value="Eggetarian">Eggetarian</option>
                  <option value="Jain">Jain</option>
                  <option value="Vegan">Vegan</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Horoscope / Astrology */}
        {activeTab === 'astrology' && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-800 text-sm border-b pb-2">Astrological & Kundali Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Time of Birth</label>
                <input
                  type="text"
                  value={data.personal?.timeOfBirth ?? ''}
                  onChange={(e) => updatePersonal('timeOfBirth', e.target.value)}
                  placeholder="e.g. 09:35 AM"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Place of Birth</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.placeOfBirth']}
                  value={data.personal?.placeOfBirth ?? ''}
                  onChange={(e) => updatePersonalLimited('placeOfBirth', 'personal.placeOfBirth', e.target.value)}
                  placeholder="e.g. Ahmedabad, Gujarat"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.placeOfBirth, 'personal.placeOfBirth')}`}
                />
                <FieldCounter value={data.personal?.placeOfBirth} limitKey="personal.placeOfBirth" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Rashi (Zodiac Moon Sign)</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.rashi']}
                  value={data.personal?.rashi ?? ''}
                  onChange={(e) => updatePersonalLimited('rashi', 'personal.rashi', e.target.value)}
                  placeholder="e.g. Mithun (Gemini)"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.rashi, 'personal.rashi')}`}
                />
                <FieldCounter value={data.personal?.rashi} limitKey="personal.rashi" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Nakshatra</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.nakshatra']}
                  value={data.personal?.nakshatra ?? ''}
                  onChange={(e) => updatePersonalLimited('nakshatra', 'personal.nakshatra', e.target.value)}
                  placeholder="e.g. Rohini / Ashwini"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.nakshatra, 'personal.nakshatra')}`}
                />
                <FieldCounter value={data.personal?.nakshatra} limitKey="personal.nakshatra" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Gotra</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.gotra']}
                  value={data.personal?.gotra ?? ''}
                  onChange={(e) => updatePersonalLimited('gotra', 'personal.gotra', e.target.value)}
                  placeholder="e.g. Kashyap"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.gotra, 'personal.gotra')}`}
                />
                <FieldCounter value={data.personal?.gotra} limitKey="personal.gotra" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Manglik Status</label>
                <select
                  value={data.personal?.manglik ?? ''}
                  onChange={(e) => updatePersonal('manglik', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none"
                >
                  <option value="">Select manglik status</option>
                  <option value="Non-Manglik">Non-Manglik</option>
                  <option value="Manglik">Manglik</option>
                  <option value="Anshik Manglik">Anshik Manglik</option>
                  <option value="Don't Know">Don't Know</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Education & Career */}
        {activeTab === 'career' && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-800 text-sm border-b pb-2">Education & Profession</h4>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Occupation / Job Title</label>
              <input
                type="text"
                maxLength={BIODATA_LIMITS['personal.professionalTitle']}
                value={data.personal?.professionalTitle ?? ''}
                onChange={(e) => updatePersonalLimited('professionalTitle', 'personal.professionalTitle', e.target.value)}
                placeholder="e.g. Senior Software Engineer"
                className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.professionalTitle, 'personal.professionalTitle')}`}
              />
              <FieldCounter value={data.personal?.professionalTitle} limitKey="personal.professionalTitle" />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Company / Organization</label>
              <input
                type="text"
                maxLength={BIODATA_LIMITS['personal.companyName']}
                value={data.personal?.companyName ?? ''}
                onChange={(e) => updatePersonalLimited('companyName', 'personal.companyName', e.target.value)}
                placeholder="e.g. Oracle India"
                className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.companyName, 'personal.companyName')}`}
              />
              <FieldCounter value={data.personal?.companyName} limitKey="personal.companyName" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Work Location (City)</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.workLocation']}
                  value={data.personal?.workLocation ?? ''}
                  onChange={(e) => updatePersonalLimited('workLocation', 'personal.workLocation', e.target.value)}
                  placeholder="e.g. Bengaluru"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.workLocation, 'personal.workLocation')}`}
                />
                <FieldCounter value={data.personal?.workLocation} limitKey="personal.workLocation" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Annual Income</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['personal.annualIncome']}
                  value={data.personal?.annualIncome ?? ''}
                  onChange={(e) => updatePersonalLimited('annualIncome', 'personal.annualIncome', e.target.value)}
                  placeholder="e.g. ₹12 LPA"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.personal?.annualIncome, 'personal.annualIncome')}`}
                />
                <FieldCounter value={data.personal?.annualIncome} limitKey="personal.annualIncome" />
              </div>
            </div>

            {/* Education Items */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-slate-700">Educational Qualifications</span>
                <button
                  type="button"
                  onClick={() => {
                    const newItem: EducationItem = {
                      id: String(Date.now()),
                      degree: '',
                      institute: '',
                      endYear: '',
                    };
                    onChange({ ...data, education: [...(data.education || []), newItem] });
                  }}
                  className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Degree
                </button>
              </div>

              {(data.education || []).map((edu, idx) => (
                <div key={edu.id || idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['education.degree']}
                      value={edu.degree ?? ''}
                      onChange={(e) => {
                        const updated = [...data.education];
                        updated[idx] = {
                          ...updated[idx],
                          degree: enforceLimitOnChange(e.target.value, edu.degree ?? '', 'education.degree'),
                        };
                        onChange({ ...data, education: updated });
                      }}
                      placeholder="Degree (e.g. B.Tech Computer Eng)"
                      className={`w-full px-2.5 py-1.5 rounded-lg border bg-white focus:outline-none focus:ring-2 ${getInputBorderClass(edu.degree, 'education.degree')}`}
                    />
                    <FieldCounter value={edu.degree} limitKey="education.degree" />
                  </div>
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['education.institute']}
                      value={edu.institute ?? ''}
                      onChange={(e) => {
                        const updated = [...data.education];
                        updated[idx] = {
                          ...updated[idx],
                          institute: enforceLimitOnChange(e.target.value, edu.institute ?? '', 'education.institute'),
                        };
                        onChange({ ...data, education: updated });
                      }}
                      placeholder="College / University"
                      className={`w-full px-2.5 py-1.5 rounded-lg border bg-white focus:outline-none focus:ring-2 ${getInputBorderClass(edu.institute, 'education.institute')}`}
                    />
                    <FieldCounter value={edu.institute} limitKey="education.institute" />
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="w-24">
                      <input
                        type="text"
                        maxLength={BIODATA_LIMITS['education.endYear']}
                        value={edu.endYear ?? ''}
                        onChange={(e) => {
                          const updated = [...data.education];
                          updated[idx] = {
                            ...updated[idx],
                            endYear: enforceLimitOnChange(e.target.value, edu.endYear ?? '', 'education.endYear'),
                          };
                          onChange({ ...data, education: updated });
                        }}
                        placeholder="Year"
                        className={`w-full px-2.5 py-1.5 rounded-lg border bg-white focus:outline-none focus:ring-2 ${getInputBorderClass(edu.endYear, 'education.endYear')}`}
                      />
                      <FieldCounter value={edu.endYear} limitKey="education.endYear" />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = data.education.filter((_, i) => i !== idx);
                        onChange({ ...data, education: updated });
                      }}
                      className="p-1.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: Family Details */}
        {activeTab === 'family' && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-800 text-sm border-b pb-2">Family Information</h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Father's Name & Occupation</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.fatherName']}
                      value={data.family?.fatherName ?? ''}
                      onChange={(e) => updateFamilyLimited('fatherName', 'family.fatherName', e.target.value)}
                      placeholder="Father Name"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.fatherName, 'family.fatherName')}`}
                    />
                    <FieldCounter value={data.family?.fatherName} limitKey="family.fatherName" />
                  </div>
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.fatherOccupation']}
                      value={data.family?.fatherOccupation ?? ''}
                      onChange={(e) => updateFamilyLimited('fatherOccupation', 'family.fatherOccupation', e.target.value)}
                      placeholder="Occupation / Business"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.fatherOccupation, 'family.fatherOccupation')}`}
                    />
                    <FieldCounter value={data.family?.fatherOccupation} limitKey="family.fatherOccupation" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Mother's Name & Occupation</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.motherName']}
                      value={data.family?.motherName ?? ''}
                      onChange={(e) => updateFamilyLimited('motherName', 'family.motherName', e.target.value)}
                      placeholder="Mother Name"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.motherName, 'family.motherName')}`}
                    />
                    <FieldCounter value={data.family?.motherName} limitKey="family.motherName" />
                  </div>
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.motherOccupation']}
                      value={data.family?.motherOccupation ?? ''}
                      onChange={(e) => updateFamilyLimited('motherOccupation', 'family.motherOccupation', e.target.value)}
                      placeholder="e.g. Homemaker / Teacher"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.motherOccupation, 'family.motherOccupation')}`}
                    />
                    <FieldCounter value={data.family?.motherOccupation} limitKey="family.motherOccupation" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Brothers & Married Status</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.brothersCount']}
                      value={data.family?.brothersCount ?? ''}
                      onChange={(e) => updateFamilyLimited('brothersCount', 'family.brothersCount', e.target.value)}
                      placeholder="e.g. 1"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.brothersCount, 'family.brothersCount')}`}
                    />
                    <FieldCounter value={data.family?.brothersCount} limitKey="family.brothersCount" />
                  </div>
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.marriedBrothers']}
                      value={data.family?.marriedBrothers ?? ''}
                      onChange={(e) => updateFamilyLimited('marriedBrothers', 'family.marriedBrothers', e.target.value)}
                      placeholder="Married / Unmarried"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.marriedBrothers, 'family.marriedBrothers')}`}
                    />
                    <FieldCounter value={data.family?.marriedBrothers} limitKey="family.marriedBrothers" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Sisters & Married Status</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.sistersCount']}
                      value={data.family?.sistersCount ?? ''}
                      onChange={(e) => updateFamilyLimited('sistersCount', 'family.sistersCount', e.target.value)}
                      placeholder="e.g. 1"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.sistersCount, 'family.sistersCount')}`}
                    />
                    <FieldCounter value={data.family?.sistersCount} limitKey="family.sistersCount" />
                  </div>
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['family.marriedSisters']}
                      value={data.family?.marriedSisters ?? ''}
                      onChange={(e) => updateFamilyLimited('marriedSisters', 'family.marriedSisters', e.target.value)}
                      placeholder="Married / Unmarried"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.marriedSisters, 'family.marriedSisters')}`}
                    />
                    <FieldCounter value={data.family?.marriedSisters} limitKey="family.marriedSisters" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Family Type & Values</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['family.familyType']}
                  value={data.family?.familyType ?? ''}
                  onChange={(e) => updateFamilyLimited('familyType', 'family.familyType', e.target.value)}
                  placeholder="e.g. Joint / Nuclear, Traditional"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.familyType, 'family.familyType')}`}
                />
                <FieldCounter value={data.family?.familyType} limitKey="family.familyType" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Family Status</label>
                <select
                  value={data.family?.familyStatus ?? ''}
                  onChange={(e) => updateFamily('familyStatus', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select family status</option>
                  <option value="Middle Class">Middle Class</option>
                  <option value="Upper Middle Class">Upper Middle Class</option>
                  <option value="Affluent">Affluent</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Native Place / Ancestral Town</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['family.nativePlace']}
                  value={data.family?.nativePlace ?? ''}
                  onChange={(e) => updateFamilyLimited('nativePlace', 'family.nativePlace', e.target.value)}
                  placeholder="e.g. Surat, Gujarat"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.family?.nativePlace, 'family.nativePlace')}`}
                />
                <FieldCounter value={data.family?.nativePlace} limitKey="family.nativePlace" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Custom Detail (Optional)</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      aria-label="Custom Name"
                      maxLength={BIODATA_LIMITS['family.additionalMembers.relation']}
                      value={customDetailRelation}
                      onChange={(e) => updateCustomFamilyDetail('relation', e.target.value)}
                      onBlur={trimCustomFamilyDetailOnBlur}
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(customDetailRelation, 'family.additionalMembers.relation')}`}
                    />
                    <FieldCounter
                      value={customDetailRelation}
                      limitKey="family.additionalMembers.relation"
                      leftLabel="Custom Name"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      aria-label="Custom Answer"
                      maxLength={BIODATA_LIMITS['family.additionalMembers.name']}
                      value={customDetailName}
                      onChange={(e) => updateCustomFamilyDetail('name', e.target.value)}
                      onBlur={trimCustomFamilyDetailOnBlur}
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(customDetailName, 'family.additionalMembers.name')}`}
                    />
                    <FieldCounter
                      value={customDetailName}
                      limitKey="family.additionalMembers.name"
                      leftLabel="Custom Answer"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: Expectations & About Me */}
        {activeTab === 'expectations' && (
          <div className="space-y-4">
            <div className="border-b pb-2">
              <h4 className="font-bold text-slate-800 text-sm">About Me & Partner Expectations</h4>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Hobbies & Interests</label>
              <input
                type="text"
                maxLength={BIODATA_LIMITS['marriage.hobbies']}
                value={data.marriage?.hobbies ?? ''}
                onChange={(e) => updateMarriageLimited('hobbies', 'marriage.hobbies', e.target.value)}
                placeholder="e.g. Reading, Travel, Cooking"
                className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.marriage?.hobbies, 'marriage.hobbies')}`}
              />
              <FieldCounter value={data.marriage?.hobbies} limitKey="marriage.hobbies" />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">About Me (Personality & Values)</label>
              <textarea
                rows={3}
                maxLength={BIODATA_LIMITS['marriage.aboutMe']}
                value={data.marriage?.aboutMe ?? ''}
                onChange={(e) => updateMarriageLimited('aboutMe', 'marriage.aboutMe', e.target.value)}
                placeholder="Share a brief introduction about yourself, your values, and outlook on life..."
                className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.marriage?.aboutMe, 'marriage.aboutMe')}`}
              />
              <FieldCounter value={data.marriage?.aboutMe} limitKey="marriage.aboutMe" />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Partner Expectations</label>
              <textarea
                rows={4}
                maxLength={BIODATA_LIMITS['marriage.partnerExpectations']}
                value={data.marriage?.partnerExpectations ?? ''}
                onChange={(e) => updateMarriageLimited('partnerExpectations', 'marriage.partnerExpectations', e.target.value)}
                placeholder="Describe your expectations regarding education, family values, lifestyle, and preferences..."
                className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.marriage?.partnerExpectations, 'marriage.partnerExpectations')}`}
              />
              <FieldCounter value={data.marriage?.partnerExpectations} limitKey="marriage.partnerExpectations" />
            </div>
          </div>
        )}

        {/* TAB 6: Contact */}
        {activeTab === 'contact' && (
          <div className="space-y-4">
            <h4 className="font-bold text-slate-800 text-sm border-b pb-2">Contact & Residence Information</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Mobile / WhatsApp Number *</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['contact.phone']}
                  value={data.contact?.phone ?? ''}
                  onChange={(e) => updateContactLimited('phone', 'contact.phone', e.target.value)}
                  placeholder="+91 98765 43210"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.contact?.phone, 'contact.phone')}`}
                />
                <FieldCounter value={data.contact?.phone} limitKey="contact.phone" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Email Address</label>
                <input
                  type="email"
                  maxLength={BIODATA_LIMITS['contact.email']}
                  value={data.contact?.email ?? ''}
                  onChange={(e) => updateContactLimited('email', 'contact.email', e.target.value)}
                  placeholder="contact@example.com"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.contact?.email, 'contact.email')}`}
                />
                <FieldCounter value={data.contact?.email} limitKey="contact.email" />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-slate-700 font-semibold mb-1">Residential Address</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['contact.address']}
                  value={data.contact?.address ?? ''}
                  onChange={(e) => updateContactLimited('address', 'contact.address', e.target.value)}
                  placeholder="e.g. 402, Shivalik Heights, Drive-In Road"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.contact?.address, 'contact.address')}`}
                />
                <FieldCounter value={data.contact?.address} limitKey="contact.address" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">City</label>
                <input
                  type="text"
                  maxLength={BIODATA_LIMITS['contact.city']}
                  value={data.contact?.city ?? ''}
                  onChange={(e) => updateContactLimited('city', 'contact.city', e.target.value)}
                  placeholder="e.g. Ahmedabad"
                  className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.contact?.city, 'contact.city')}`}
                />
                <FieldCounter value={data.contact?.city} limitKey="contact.city" />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">State & Country</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['contact.state']}
                      value={data.contact?.state ?? ''}
                      onChange={(e) => updateContactLimited('state', 'contact.state', e.target.value)}
                      placeholder="Gujarat"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.contact?.state, 'contact.state')}`}
                    />
                    <FieldCounter value={data.contact?.state} limitKey="contact.state" />
                  </div>
                  <div>
                    <input
                      type="text"
                      maxLength={BIODATA_LIMITS['contact.country']}
                      value={data.contact?.country ?? ''}
                      onChange={(e) => updateContactLimited('country', 'contact.country', e.target.value)}
                      placeholder="India"
                      className={`w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 ${getInputBorderClass(data.contact?.country, 'contact.country')}`}
                    />
                    <FieldCounter value={data.contact?.country} limitKey="contact.country" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
