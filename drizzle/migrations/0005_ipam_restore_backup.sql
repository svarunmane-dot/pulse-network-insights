CREATE FUNCTION public.ipam_restore_backup(payload jsonb, replace_existing boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE
  uid uuid := auth.uid();
  s jsonb; a jsonb; sid uuid; n integer; total integer := 0;
  subnets_added integer := 0; subnets_existing integer := 0;
  addresses_added integer := 0; addresses_existing integer := 0;
BEGIN
  IF uid IS NULL OR public.ipam_has_access() IS NOT TRUE THEN RAISE EXCEPTION 'IPAM access is unavailable' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(payload) IS DISTINCT FROM 'array' OR jsonb_array_length(payload) > 1000 THEN RAISE EXCEPTION 'Invalid backup'; END IF;
  IF replace_existing THEN DELETE FROM public.ipam_subnets WHERE user_id=uid; END IF;
  FOR s IN SELECT value FROM jsonb_array_elements(payload) LOOP
    sid := NULL;
    INSERT INTO public.ipam_subnets(name,network,vlan,site,notes)
      VALUES(s->>'name',(s->>'network')::cidr,(s->>'vlan')::integer,COALESCE(s->>'site',''),COALESCE(s->>'notes',''))
      ON CONFLICT (user_id,network) DO NOTHING RETURNING id INTO sid;
    IF sid IS NULL THEN
      subnets_existing := subnets_existing + 1;
      SELECT id INTO sid FROM public.ipam_subnets WHERE user_id=uid AND network=(s->>'network')::cidr;
      IF sid IS NULL THEN RAISE EXCEPTION 'Invalid backup'; END IF;
    ELSE
      subnets_added := subnets_added + 1;
    END IF;
    IF jsonb_typeof(s->'addresses')='array' THEN
      total := total + jsonb_array_length(s->'addresses');
      IF total > 10000 THEN RAISE EXCEPTION 'Invalid backup'; END IF;
      FOR a IN SELECT value FROM jsonb_array_elements(s->'addresses') LOOP
        INSERT INTO public.ipam_allocations(subnet_id,address,hostname,status,notes)
          VALUES(sid,(a->>'address')::inet,COALESCE(a->>'hostname',''),COALESCE(a->>'status','reserved'),COALESCE(a->>'notes',''))
          ON CONFLICT (subnet_id,address) DO NOTHING;
        GET DIAGNOSTICS n = ROW_COUNT;
        IF n = 1 THEN addresses_added := addresses_added + 1; ELSE addresses_existing := addresses_existing + 1; END IF;
      END LOOP;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('subnetsAdded',subnets_added,'subnetsExisting',subnets_existing,'addressesAdded',addresses_added,'addressesExisting',addresses_existing);
END; $$;
REVOKE ALL ON FUNCTION public.ipam_restore_backup(jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ipam_restore_backup(jsonb,boolean) TO authenticated;