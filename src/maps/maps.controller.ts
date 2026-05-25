import { Controller, Get, Query } from '@nestjs/common';
import axios from 'axios';

@Controller('maps')
export class MapsController {
  @Get('search')
  async search(@Query('q') q: string) {
    try {
      const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;

      const response = await axios.get(
        'https://maps.googleapis.com/maps/api/place/autocomplete/json',
        {
          params: {
            input: q,
            key: GOOGLE_API_KEY,
          },
        },
      );

      return response.data.predictions;
    } catch (err) {
      console.log('❌ GOOGLE MAPS ERROR:', err);

      return [];
    }
  }

  @Get('place-details')
  async placeDetails(@Query('placeId') placeId: string) {
    try {
      const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;

      const response = await axios.get(
        'https://maps.googleapis.com/maps/api/place/details/json',
        {
          params: {
            place_id: placeId,
            key: GOOGLE_API_KEY,
          },
        },
      );

      return response.data.result || {};
    } catch (err) {
      console.log('❌ PLACE DETAILS ERROR FULL:', err?.response?.data || err);

      return {
        error: true,
        message: 'place details failed',
      };
    }
  }
}
