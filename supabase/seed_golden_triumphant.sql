-- Idempotent SQL Seed for School #1: Golden Triumphant Montessori School & Golden Triumphant College
-- Run in Supabase Dashboard -> SQL Editor if onboarding from CLI is blocked by local firewall/ISP.
-- Note: After running this, upload local images from schools/assets/golden-triumphant/ to Supabase Storage bucket `school-public`,
-- or run `npm run onboard-school -- ./schools/golden-triumphant.json` on a fresh DB to auto-upload all images and send the owner invite.

do $$
declare
  v_school_id uuid;
  v_session_id uuid;
begin
  select id into v_school_id from public.schools where slug = 'golden-triumphant';

  if v_school_id is null then
    insert into public.schools (name, secondary_name, slug, status, timezone)
    values (
      'Golden Triumphant Montessori School',
      'Golden Triumphant College',
      'golden-triumphant',
      'active',
      'Africa/Lagos'
    )
    returning id into v_school_id;

    insert into public.school_settings (
      school_id, tagline, motto, vision, mission, campus_address, same_campus_note,
      contact_email, leadership_email, phone_primary, whatsapp_number, school_code,
      bank_payment_instructions
    ) values (
      v_school_id,
      'Unified Montessori, Primary & Secondary College Campus — Papalanto, Ewekoro',
      'Education: The Golden Legacy',
      'To raise confident, morally upright, intellectually curious lifelong learners who carry the Golden Legacy into every sphere of society.',
      'To deliver authentic Montessori early childhood education, strong primary foundations, and forward-thinking secondary education backed by safe facilities, dedicated educators, and transparent digital school management.',
      'Emiloju Street, Papalanto, Ewekoro, Ogun State, Nigeria',
      'Golden Triumphant Montessori School (Creche, Reception, Nursery & Basic 1–6) and Golden Triumphant College (JSS1–JSS3 & S.S I–S.S III) operate on the same unified campus at Emiloju Street, Papalanto, Ewekoro.',
      'goldentriumphantschool@gmail.com',
      'busolaaladelusi@gmail.com',
      '+2348133540220',
      '+2348133540220',
      'GTMS-PAPALANTO',
      'Pay school fees conveniently online via Paystack/Monnify, or pay at the school bursary for instant official receipts and invoice tracking.'
    );

    insert into public.leadership_profiles (school_id, full_name, title, bio, email, sort_order)
    values (
      v_school_id,
      'Mrs. Busola Aladelusi',
      'Founder & Proprietress',
      'Welcome to Golden Triumphant Montessori School and Golden Triumphant College in Papalanto, Ewekoro. Our commitment is to nurture every child from Creche, Reception, and Montessori Nursery through Basic 1–6 and Secondary College (JSS1–S.S III) with academic excellence, character formation, practical confidence, and modern digital readiness—truly building Education: The Golden Legacy.',
      'busolaaladelusi@gmail.com',
      1
    );

    insert into public.programs (school_id, slug, title, age_or_grade_range, summary, curriculum_highlights, class_levels, sort_order)
    values
      (
        v_school_id,
        'montessori',
        'Early Years / Montessori',
        'Creche, Reception 1–2 & Nursery 1–2',
        'Child-centered Montessori prepared environments nurturing independence, sensory discovery, phonics, and early numeracy.',
        '["Practical Life & Grace and Courtesy","Sensorial Apparatus & Fine Motor Skills","Phonics, Early Reading & Language Enrichment","Concrete Montessori Mathematics"]'::jsonb,
        '["Creche","Reception 1","Reception 2","Nursery 1","Nursery 2"]'::jsonb,
        1
      ),
      (
        v_school_id,
        'primary',
        'Primary School (Basic 1–6)',
        'Basic 1 – Basic 6',
        'Montessori-enriched academic foundations combining core literacy, numeracy, STEM discovery, ICT readiness, and Career Day confidence.',
        '["English Comprehension, Phonics & Creative Writing","Mathematics & Quantitative Reasoning","Basic Science, ICT & Early CBT Familiarity","Common Entrance & College Transition Readiness"]'::jsonb,
        '["Basic 1","Basic 2","Basic 3","Basic 4","Basic 5","Basic 6"]'::jsonb,
        2
      ),
      (
        v_school_id,
        'college',
        'Golden Triumphant College',
        'Secondary (JSS1 – S.S III)',
        'Disciplined secondary education on the same unified campus preparing scholars for BECE, WAEC, NECO, and UTME with CBT analytics.',
        '["Junior Secondary Broad STEM & Humanities Curriculum","Senior Secondary Sciences, Business & Humanities Tracks","Timed CBT Exams & Digital Report Card Tracking","Leadership, Moral Mentorship & Career Guidance"]'::jsonb,
        '["JSS1","JSS2","JSS3","S.S I","S.S II","S.S III"]'::jsonb,
        3
      );

    insert into public.admission_sessions (school_id, name, starts_on, is_open, application_fee_kobo)
    values (v_school_id, '2027/2028 Academic Session (Starting September 2027)', '2027-09-01', true, 0);

    insert into public.fee_items (school_id, section, class_group, title, amount_kobo, levy_kobo, notes, sort_order)
    values
      (v_school_id, 'Early Years / Montessori', 'Creche & Reception 1–2', 'Termly Tuition', 5000000, 500000, 'Update actual termly amount in Bursary Fee Structures (stored in kobo).', 1),
      (v_school_id, 'Early Years / Montessori', 'Nursery 1 – Nursery 2', 'Termly Tuition', 6000000, 500000, 'Update actual termly amount in Bursary Fee Structures.', 2),
      (v_school_id, 'Primary School', 'Basic 1 – Basic 6', 'Termly Tuition', 7500000, 1000000, 'Update actual termly amount in Bursary Fee Structures.', 3),
      (v_school_id, 'Golden Triumphant College', 'JSS1 – S.S III', 'Termly Tuition', 9500000, 1500000, 'Update actual termly amount in Bursary Fee Structures.', 4);

    insert into public.notices (school_id, title, body, category, status, pinned, event_date, published_at)
    values
      (
        v_school_id,
        'Admissions Open for September 2027 Academic Session',
        'Applications are officially open for Creche, Reception 1–2, Nursery 1–2, Basic 1–6, and Golden Triumphant College (JSS1–S.S III) at Emiloju Street, Papalanto, Ewekoro for the 2027/2028 session commencing September 2027.',
        'urgent',
        'published',
        true,
        '2027-09-01',
        now()
      ),
      (
        v_school_id,
        'School Portal, Result Checker, CBT & Fees Active',
        'Parents and students can now check verified termly results, take CBT exams & e-Learning lessons, and pay school fees online with instant printable receipts.',
        'general',
        'published',
        true,
        null,
        now()
      );

    insert into public.academic_sessions (school_id, name, starts_on, ends_on, is_current)
    values (v_school_id, '2027/2028 Academic Session (Starting September 2027)', '2027-09-01', '2028-07-31', true)
    returning id into v_session_id;

    insert into public.terms (school_id, session_id, name, starts_on, ends_on, next_term_begins_on, is_current)
    values (v_school_id, v_session_id, 'First Term', '2027-09-01', '2027-12-15', '2028-01-10', true);

    insert into public.school_classes (school_id, name, section, sort_order)
    values
      (v_school_id, 'Creche', 'Early Years / Montessori', 1),
      (v_school_id, 'Reception 1', 'Early Years / Montessori', 2),
      (v_school_id, 'Reception 2', 'Early Years / Montessori', 3),
      (v_school_id, 'Nursery 1', 'Early Years / Montessori', 4),
      (v_school_id, 'Nursery 2', 'Early Years / Montessori', 5),
      (v_school_id, 'Basic 1', 'Primary School (Basic 1–6)', 6),
      (v_school_id, 'Basic 2', 'Primary School (Basic 1–6)', 7),
      (v_school_id, 'Basic 3', 'Primary School (Basic 1–6)', 8),
      (v_school_id, 'Basic 4', 'Primary School (Basic 1–6)', 9),
      (v_school_id, 'Basic 5', 'Primary School (Basic 1–6)', 10),
      (v_school_id, 'Basic 6', 'Primary School (Basic 1–6)', 11),
      (v_school_id, 'JSS1', 'Golden Triumphant College', 12),
      (v_school_id, 'JSS2', 'Golden Triumphant College', 13),
      (v_school_id, 'JSS3', 'Golden Triumphant College', 14),
      (v_school_id, 'S.S I', 'Golden Triumphant College', 15),
      (v_school_id, 'S.S II', 'Golden Triumphant College', 16),
      (v_school_id, 'S.S III', 'Golden Triumphant College', 17);

    insert into public.subjects (school_id, name, code)
    values
      (v_school_id, 'English Language', 'ENG'),
      (v_school_id, 'Mathematics', 'MTH'),
      (v_school_id, 'Basic Science & Technology', 'BST'),
      (v_school_id, 'Phonics & Diction', 'PHN'),
      (v_school_id, 'Civic & Moral Education', 'CVE');

    insert into public.result_auto_comments (school_id, min_score, max_score, next_term_bill_note, class_teacher_comment, principal_comment)
    values
      (v_school_id, 0, 39, 'Please settle outstanding term balance at the Bursary.', 'Needs closer revision and extra guided support.', 'Fair attempt. Encourage daily reading practice at home.'),
      (v_school_id, 40, 69, 'Next term fees schedule attached on the Bursary Portal.', 'Good effort; can achieve even higher with consistency.', 'A commendable term performance.'),
      (v_school_id, 70, 100, 'Next term fees schedule attached on the Bursary Portal.', 'Outstanding academic performance and conduct!', 'Excellent work — keep striving for excellence.');
  end if;
end $$;
