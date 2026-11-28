

import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

// Use the exact database URL if we want to verify via pg, 
// wait, we can verify via Supabase service_role client directly 
// because it has access to the public schema by default.

async function provisionUser(email: string, password: string, role: string) {
  console.log(`\nProvisioning ${email}...`)

  // Check if user exists
  const { data: usersData, error: listError } = await supabase.auth.admin.listUsers()
  if (listError) {
    throw listError
  }

  const existingUser = usersData.users.find(u => u.email === email)
  let userId: string

  if (existingUser) {
    console.log(`User ${email} already exists in auth.users.`)
    userId = existingUser.id

    // Update metadata just in case
    await supabase.auth.admin.updateUserById(userId, {
      user_metadata: { role }
    })
  } else {
    console.log(`Creating user ${email} in auth.users...`)
    const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role }
    })

    if (createError) {
      throw createError
    }
    userId = newUser.user.id
  }

  // Verify synchronization into public.users
  console.log(`Verifying synchronization for ${userId} in public.users...`)

  // Wait briefly for the trigger to fire
  await new Promise(resolve => setTimeout(resolve, 500))

  const { data: publicUser, error: selectError } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single()

  if (selectError) {
    console.error(`Error querying public.users for ${userId}:`, selectError.message)
    throw selectError
  }

  if (!publicUser) {
    throw new Error(`User ${userId} not found in public.users! Trigger failed.`)
  }

  if (publicUser.role !== role) {
    throw new Error(`Role mismatch in public.users! Expected ${role}, got ${publicUser.role}`)
  }

  console.log(`User ${email} successfully provisioned and verified as '${publicUser.role}'.`)
}

async function main() {
  try {
    await provisionUser('owner@autovault.com', 'owner123456', 'owner')
    await provisionUser('staff@autovault.com', 'staff123456', 'staff')
    console.log('\nAll development users provisioned successfully.')
  } catch (error) {
    console.error('\nFailed to provision users:', error)
    process.exit(1)
  }
}

main()
