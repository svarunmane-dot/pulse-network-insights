CREATE TABLE public.ipam_licenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL,
  paid_until timestamptz,
  issued_by uuid NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX ipam_licenses_user_id_idx ON public.ipam_licenses (user_id);
GRANT SELECT ON public.ipam_licenses TO authenticated;
GRANT ALL ON public.ipam_licenses TO service_role;
ALTER TABLE public.ipam_licenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_licenses ON public.ipam_licenses FOR SELECT TO authenticated USING (public.ipam_is_admin() AND public.ipam_session_valid() AND (auth.jwt()->>'aal')='aal2');

CREATE FUNCTION public.ipam_admin_issue_license(target uuid, until_at timestamptz DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE target_email text; l public.ipam_licenses;
BEGIN
  IF (public.ipam_is_admin() AND public.ipam_session_valid() AND (auth.jwt()->>'aal')='aal2') IS NOT TRUE THEN RAISE EXCEPTION 'Administrator verification required' USING ERRCODE='42501'; END IF;
  IF target IS NULL OR target=auth.uid() OR EXISTS(SELECT 1 FROM public.ipam_roles WHERE user_id=target) THEN RAISE EXCEPTION 'Cannot license an administrator'; END IF;
  IF until_at IS NOT NULL AND until_at<=now() THEN RAISE EXCEPTION 'Access end must be in the future'; END IF;
  SELECT email INTO target_email FROM public.ipam_memberships WHERE user_id=target;
  IF target_email IS NULL THEN RAISE EXCEPTION 'IPAM account not found'; END IF;
  INSERT INTO public.ipam_licenses(user_id,email,paid_until,issued_by) VALUES(target,target_email,until_at,auth.uid()) RETURNING * INTO l;
  INSERT INTO public.ipam_admin_audit(actor_id,subject_id,action) VALUES(auth.uid(),target,'license-issued');
  RETURN jsonb_build_object('id',l.id,'userId',l.user_id,'email',l.email,'paidUntil',l.paid_until,'issuedAt',l.issued_at);
END; $$;
REVOKE ALL ON FUNCTION public.ipam_admin_issue_license(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ipam_admin_issue_license(uuid,timestamptz) TO authenticated;

CREATE FUNCTION public.ipam_admin_licenses() RETURNS SETOF public.ipam_licenses LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF (public.ipam_is_admin() AND public.ipam_session_valid() AND (auth.jwt()->>'aal')='aal2') IS NOT TRUE THEN RAISE EXCEPTION 'Administrator verification required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT * FROM public.ipam_licenses ORDER BY issued_at DESC;
END; $$;
REVOKE ALL ON FUNCTION public.ipam_admin_licenses() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ipam_admin_licenses() TO authenticated;

CREATE FUNCTION public.ipam_admin_revoke_license(license_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE subject uuid;
BEGIN
  IF (public.ipam_is_admin() AND public.ipam_session_valid() AND (auth.jwt()->>'aal')='aal2') IS NOT TRUE THEN RAISE EXCEPTION 'Administrator verification required' USING ERRCODE='42501'; END IF;
  UPDATE public.ipam_licenses SET revoked_at=now() WHERE id=license_id AND revoked_at IS NULL AND redeemed_at IS NULL RETURNING user_id INTO subject;
  IF subject IS NULL THEN RAISE EXCEPTION 'License not found, already used or already cancelled'; END IF;
  INSERT INTO public.ipam_admin_audit(actor_id,subject_id,action) VALUES(auth.uid(),subject,'license-revoked');
END; $$;
REVOKE ALL ON FUNCTION public.ipam_admin_revoke_license(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ipam_admin_revoke_license(uuid) TO authenticated;

CREATE FUNCTION public.ipam_redeem_license(license_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.ipam_licenses;
BEGIN
  IF auth.uid() IS NULL OR public.ipam_session_valid() IS NOT TRUE THEN RAISE EXCEPTION 'Current IPAM session required' USING ERRCODE='42501'; END IF;
  SELECT * INTO l FROM public.ipam_licenses WHERE id=license_id AND user_id=auth.uid() FOR UPDATE;
  IF l.id IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  IF l.revoked_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','revoked'); END IF;
  IF l.redeemed_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','used'); END IF;
  IF l.paid_until IS NOT NULL AND l.paid_until<=now() THEN RETURN jsonb_build_object('ok',false,'reason','expired'); END IF;
  UPDATE public.ipam_memberships SET status='paid',paid_until=l.paid_until,updated_at=now() WHERE user_id=auth.uid() AND status<>'blocked';
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  UPDATE public.ipam_licenses SET redeemed_at=now() WHERE id=l.id;
  INSERT INTO public.ipam_admin_audit(actor_id,subject_id,action) VALUES(auth.uid(),auth.uid(),'license-redeemed');
  RETURN jsonb_build_object('ok',true,'paidUntil',l.paid_until);
END; $$;
REVOKE ALL ON FUNCTION public.ipam_redeem_license(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ipam_redeem_license(uuid) TO authenticated;