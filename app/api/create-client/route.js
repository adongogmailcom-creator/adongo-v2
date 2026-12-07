import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';

export async function POST(request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: '.env.local में SUPABASE_SERVICE_ROLE_KEY नहीं मिली। कृपया सेव करके npm run dev रीस्टार्ट करें।' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await request.json();
    const { email, full_name, business_name, city, mobile, shop_category } = body;

    if (!email || !email.trim()) {
      return NextResponse.json({ error: 'Client Email जरूरी है।' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. चेक करें कि यह ईमेल पहले से profiles में मौजूद तो नहीं है
    const { data: existingProfile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (existingProfile) {
      if (existingProfile.role !== 'client') {
        return NextResponse.json(
          { error: `यह ईमेल (${cleanEmail}) पहले से ${existingProfile.role} अकाउंट में इस्तेमाल हो रहा है। कृपया क्लाइंट का ईमेल डालें।` },
          { status: 400 }
        );
      }
      return NextResponse.json({
        success: true,
        alreadyExists: true,
        profile: existingProfile,
        password: existingProfile.generated_password || null,
      });
    }

    // 2. नया 8-अक्षर का आसान पासवर्ड बनाएं (उदाहरण: ADG@4829)
    const generatedPassword = `ADG@${Math.floor(1000 + Math.random() * 9000)}`;

    // 3. Supabase Auth में नया यूजर बनाएं
    let userId = null;
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: generatedPassword,
      email_confirm: true,
      user_metadata: {
        full_name: full_name || business_name || 'Client',
        role: 'client',
      },
    });

    if (authError) {
      const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
      const foundUser = listData?.users?.find(
        (u) => u.email?.toLowerCase() === cleanEmail
      );

      if (foundUser) {
        userId = foundUser.id;
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          password: generatedPassword,
          email_confirm: true,
        });
      } else {
        return NextResponse.json({ error: authError.message }, { status: 400 });
      }
    } else {
      userId = authData.user.id;
    }

    // 4. profiles टेबल में क्लाइंट की डिटेल और पासवर्ड सेव करें
    const { data: profileData, error: profError } = await supabaseAdmin
      .from('profiles')
      .upsert(
        {
          id: userId,
          email: cleanEmail,
          full_name: full_name || business_name || 'Client',
          business_name: business_name || full_name || '',
          shop_category: shop_category || 'General',
          city: city || 'Ujjain',
          mobile: mobile || '',
          role: 'client',
          status: 'approved',
          generated_password: generatedPassword,
        },
        { onConflict: 'id' }
      )
      .select()
      .single();

    if (profError) {
      return NextResponse.json({ error: profError.message }, { status: 400 });
    }

    // 5. Zoho Mail (SMTP) से क्लाइंट को ऑटोमेटिक ईमेल भेजें
    let emailSent = false;
    const zohoEmail = process.env.ZOHO_EMAIL;
    const zohoPass = process.env.ZOHO_APP_PASSWORD;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://adongo.store';

    if (zohoEmail && zohoPass) {
      try {
        const transporter = nodemailer.createTransport({
          host: 'smtp.zoho.in',
          port: 465,
          secure: true,
          auth: {
            user: zohoEmail,
            pass: zohoPass,
          },
        });

        const clientDisplayName = business_name || full_name || 'Partner';
        const loginLink = `${siteUrl}/client-login`;

        await transporter.sendMail({
          from: `"ADONGO" <${zohoEmail}>`,
          to: cleanEmail,
          subject: 'Your ADONGO Client Dashboard Login Details',
          text: `Hello ${clientDisplayName},\n\nYour ADONGO Client Dashboard account is ready for live ad monitoring.\n\nLogin Link: ${loginLink}\nUser ID (Email): ${cleanEmail}\nPassword: ${generatedPassword}\n\nThank you,\nTeam ADONGO`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
              <h2 style="color: #0284c7; margin-bottom: 10px;">Welcome to ADONGO!</h2>
              <p>Hello <strong>${clientDisplayName}</strong>,</p>
              <p>Your ADONGO Client Dashboard account has been created so you can monitor your advertisement plays live.</p>
              <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin: 16px 0; border: 1px solid #cbd5e1;">
                <p style="margin: 6px 0;"><strong>Login Link:</strong> <a href="${loginLink}">${loginLink}</a></p>
                <p style="margin: 6px 0;"><strong>User ID (Email):</strong> ${cleanEmail}</p>
                <p style="margin: 6px 0;"><strong>Password:</strong> <span style="color: #d97706; font-weight: bold;">${generatedPassword}</span></p>
              </div>
              <p style="font-size: 12px; color: #64748b;">Thank you,<br/>Team ADONGO</p>
            </div>
          `,
        });

        emailSent = true;
      } catch (mailErr) {
        console.error('Zoho Email Error:', mailErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      alreadyExists: false,
      emailSent,
      profile: profileData,
      password: generatedPassword,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}