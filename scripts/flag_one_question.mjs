import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Parse .env.local
const envPath = path.resolve('.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
const env = {};
envContent.split('\n').forEach((line) => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    const key = match[1];
    let value = match[2] || '';
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.substring(1, value.length - 1);
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.substring(1, value.length - 1);
    }
    env[key] = value.trim();
  }
});

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Error: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing in .env.local');
  process.exit(1);
}

const supabase = createClient(url, key);

async function run() {
  // Let's check for any existing question to flag
  const { data: questions, error } = await supabase
    .from('questions')
    .select('*')
    .eq('status', 'closed')
    .limit(1);

  if (error) {
    console.error('Error fetching questions:', error);
    process.exit(1);
  }

  if (questions && questions.length > 0) {
    const q = questions[0];
    console.log(`Flagging existing question: "${q.text_he}"`);
    const { error: updateError } = await supabase
      .from('questions')
      .update({ needs_human_resolution: true })
      .eq('id', q.id);

    if (updateError) {
      console.error('Error updating question:', updateError);
    } else {
      console.log('✓ Successfully flagged existing question. Refresh the admin page to see it!');
    }
  } else {
    // Let's create a new mock question that needs human resolution
    console.log('No closed questions found. Creating a new reality show question escalated by agent...');
    // Fetch an active category to use
    const { data: categories } = await supabase.from('categories').select('*').eq('active', true).limit(1);
    const catId = categories?.[0]?.id || 1;

    const newQuestion = {
      text_he: 'האם אמילי בכתה בפרק האחרון של האח הגדול?',
      category_id: catId,
      options: [
        { id: 'a', text_he: 'כן, היא בכתה' },
        { id: 'b', text_he: 'לא, היא לא בכתה' }
      ],
      opens_at: new Date(Date.now() - 3600000).toISOString(),
      closes_at: new Date(Date.now() - 600000).toISOString(),
      resolves_at: new Date().toISOString(),
      status: 'closed',
      needs_human_resolution: true
    };

    const { error: insertError } = await supabase.from('questions').insert(newQuestion);
    if (insertError) {
      console.error('Error inserting question:', insertError);
    } else {
      console.log('✓ Successfully created a new escalated question! Refresh the admin page to see it.');
    }
  }
}

run();
