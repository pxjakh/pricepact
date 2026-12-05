import { TRADES, type Trade, validateRequired } from '@pricepact/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Body, Button, Choice, Field, Heading, Loading, Notice, Screen } from '@/components/ui';
import { getMyBusiness, saveBusiness } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readableError } from '@/lib/supabase';

/** Create or edit the contractor's business. */
export default function BusinessSetup() {
  const router = useRouter();
  const { session } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isEdit, setIsEdit] = useState(false);
  const [name, setName] = useState('');
  const [trade, setTrade] = useState<Trade | null>(null);
  const [area, setArea] = useState('');
  const [license, setLicense] = useState('');
  const [insurance, setInsurance] = useState('');
  const [crew, setCrew] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session) return;
    getMyBusiness(session.user.id)
      .then((b) => {
        if (b) {
          setIsEdit(true);
          setName(b.name);
          setTrade(b.trade);
          setArea(b.service_area);
          setLicense(b.license_number ?? '');
          setInsurance(b.insurance_provider ?? '');
          setCrew(b.crew.join(', '));
        }
      })
      .catch((e) => setFormError(readableError(e)))
      .finally(() => setLoading(false));
  }, [session]);

  async function save() {
    const next = {
      name: validateRequired(name, 'a business name', 2, 120),
      trade: trade ? null : 'Pick your main trade.',
      area: validateRequired(area, 'your service area', 2, 120),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean) || !session || !trade) return;
    setBusy(true);
    try {
      await saveBusiness(session.user.id, {
        name: name.trim(),
        trade,
        service_area: area.trim(),
        license_number: license.trim() || null,
        insurance_provider: insurance.trim() || null,
        crew: crew
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
          .slice(0, 50),
      });
      if (isEdit) router.back();
      else router.replace('/dashboard');
    } catch (e) {
      setFormError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;

  return (
    <Screen title={isEdit ? 'Edit business' : 'Your business'}>
      <Heading>{isEdit ? 'Edit your business' : 'Set up your business'}</Heading>
      <Body muted>Customers see this when you invite them, so make it match your paperwork.</Body>
      <Field label="Business name" value={name} onChangeText={setName} error={errors.name} />
      <Choice label="Main trade" options={TRADES} value={trade} onChange={setTrade} />
      {errors.trade ? <Notice tone="danger">{errors.trade}</Notice> : null}
      <Field
        label="Service area"
        hint="City, county or ZIP codes you cover"
        value={area}
        onChangeText={setArea}
        error={errors.area}
      />
      <Field label="Contractor license number (optional)" value={license} onChangeText={setLicense} />
      <Field label="Insurance provider (optional)" value={insurance} onChangeText={setInsurance} />
      <Notice>
        PricePact shows your license and insurance to customers as you typed them. It doesn’t verify them yet.
      </Notice>
      <Field
        label="Crew members (optional)"
        hint="Names separated by commas. Only you log in; crew names can be added to jobs."
        value={crew}
        onChangeText={setCrew}
      />
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <Button label={isEdit ? 'Save changes' : 'Continue'} onPress={save} loading={busy} />
    </Screen>
  );
}
