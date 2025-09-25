import { YouTubeMusicPlayer } from './YouTubeMusicPlayer';
import * as readline from 'readline';

async function askQuestion(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question(question, (answer: string) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main(): Promise<void> {
  try {
    console.log('🎵 YOUTUBE MUSIC PLAYER AUTOMATION (TypeScript)');
    console.log('='.repeat(50));
    console.log('✨ Versión simplificada - Solo reproducción');
    console.log('='.repeat(50));

    // Configuración
    const config = {
      headless: false, // Cambia a true para modo sin interfaz
      slowMo: 0
    };

    // Preguntar por la canción
    const song = await askQuestion('🎵 Ingresa el nombre de la canción que quieres reproducir: ') || 
                 "Despacito Luis Fonsi";

    console.log(`\nIniciando reproducción de: ${song}`);
    console.log('-'.repeat(50));

    // Crear y ejecutar player
    const player = new YouTubeMusicPlayer(config);
    const success = await player.runAutomation(song);

    if (success) {
      console.log('\n✅ ¡Automation completada exitosamente!');
      console.log('🎉 El video se reprodujo correctamente');
    } else {
      console.log('\n❌ Error en la automatización');
      console.log('📋 Revisa el archivo youtube_player.log para más detalles');
    }

  } catch (error) {
    console.error('❌ Error fatal:', error);
    process.exit(1);
  }
}

// Ejecutar solo si es el archivo principal
if (require.main === module) {
  main().catch(console.error);
}

export { main };