export class CreateUserDto {
  email: string;
  name: string;
  password: string;
  role: string;
  company: {
    connect: {
      id: string;
    };
  };
}
