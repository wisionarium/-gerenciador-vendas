#!/usr/bin/env node
/**
 * Script utilitário para remoção definitiva de funcionário/usuário do banco de dados (SellDay).
 * 
 * Uso:
 *   node remover-funcionario.js
 *   node remover-funcionario.js <id ou email>
 * 
 * Exemplo:
 *   node remover-funcionario.js 3
 *   node remover-funcionario.js brenda@equipe.com
 */

const db = require('./db');

async function main() {
  await db.ready;
  const arg = process.argv[2];

  const users = await db.all('SELECT id, name, email, role, active FROM users ORDER BY id ASC');

  if (!arg) {
    console.log('\n========================================');
    console.log('   SELLDAY - REMOVER FUNCIONÁRIO DO BANCO');
    console.log('========================================\n');
    console.log('Lista de usuários no banco de dados:');
    for (const u of users) {
      console.log(`  [ID: ${u.id}] ${u.name.padEnd(20)} (${u.email}) - Perfil: ${u.role} - Ativo: ${u.active ? 'Sim' : 'Não'}`);
    }
    console.log('\nPara remover um funcionário, passe o ID ou e-mail como argumento:');
    console.log('  node remover-funcionario.js <ID ou email>');
    console.log('Exemplo:');
    console.log('  node remover-funcionario.js 2\n');
    process.exit(0);
  }

  const target = users.find(u => String(u.id) === String(arg).trim() || u.email.toLowerCase() === String(arg).trim().toLowerCase());
  if (!target) {
    console.error(`\n[ERRO] Usuário "${arg}" não encontrado no banco de dados.\n`);
    process.exit(1);
  }

  if (target.role === 'admin') {
    const adminCount = users.filter(u => u.role === 'admin' && u.active).length;
    if (adminCount <= 1) {
      console.error('\n[ERRO] Não é possível excluir o único administrador ativo do sistema.\n');
      process.exit(1);
    }
  }

  // Encontra um admin para reatribuir registros de autoria
  const fallbackAdmin = users.find(u => u.role === 'admin' && String(u.id) !== String(target.id)) || { id: 1 };

  console.log(`\nIniciando exclusão definitiva de: [${target.id}] ${target.name} (${target.email})...`);

  // Transfere autoria de tabelas com chave estrangeira para o admin
  try { await db.run('UPDATE sales SET created_by=? WHERE created_by=?', fallbackAdmin.id, target.id); } catch {}
  try { await db.run('UPDATE canceled_sales SET canceled_by=? WHERE canceled_by=?', fallbackAdmin.id, target.id); } catch {}
  try { await db.run('UPDATE extra_payouts SET created_by=? WHERE created_by=?', fallbackAdmin.id, target.id); } catch {}
  try { await db.run('UPDATE payouts SET created_by=? WHERE created_by=?', fallbackAdmin.id, target.id); } catch {}
  try { await db.run('UPDATE commission_discounts SET created_by=? WHERE created_by=?', fallbackAdmin.id, target.id); } catch {}
  try { await db.run('UPDATE swap_weeks SET created_by=? WHERE created_by=?', fallbackAdmin.id, target.id); } catch {}

  // Remove registros atrelados à pessoa
  const tables = [
    'DELETE FROM push_subscriptions WHERE user_id=?',
    'DELETE FROM work_schedules WHERE user_id=?',
    'DELETE FROM seller_settings WHERE seller_id=?',
    'DELETE FROM seller_goals WHERE seller_id=?',
    'DELETE FROM call_records WHERE seller_id=?',
    'DELETE FROM commissions WHERE seller_id=?',
    'DELETE FROM commission_discounts WHERE seller_id=?',
    'DELETE FROM extra_payouts WHERE seller_id=?',
    'DELETE FROM payouts WHERE seller_id=?',
    'DELETE FROM punches WHERE seller_id=?',
    'DELETE FROM sale_participants WHERE seller_id=?',
    'DELETE FROM notification_log WHERE user_id=?',
    'DELETE FROM daily_phrases WHERE seller_id=?',
    'DELETE FROM daily_draws WHERE seller_id=?',
    'DELETE FROM swap_weeks WHERE person_id=?',
  ];

  for (const sql of tables) {
    try { await db.run(sql, target.id); } catch {}
  }

  // Remove do cadastro de usuários
  await db.run('DELETE FROM users WHERE id=?', target.id);

  console.log(`[SUCESSO] Funcionário [${target.id}] ${target.name} removido definitivamente do banco de dados!\n`);
  process.exit(0);
}

main().catch(err => {
  console.error('\n[ERRO]', err.message || err);
  process.exit(1);
});
