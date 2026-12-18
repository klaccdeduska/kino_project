import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from '../database/database.module';
import { AuthController } from './auth.controller';
import { FavoritesController } from './favorites.controller';
import { PreferredGenresController } from './preferred-genres.controller';
import { AuthService } from './auth.service';
import { ExcludedMoviesController } from './excluded-movies.controller';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: {
        expiresIn: '7d',
      },
    }),
  ],
  controllers: [
    AuthController,
    FavoritesController,
    PreferredGenresController,
    ExcludedMoviesController,
  ],
  providers: [AuthService],
  exports: [JwtModule, AuthService],
})
export class AuthModule { }
