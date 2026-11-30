import * as Yup from 'yup';

export const CreateApiKeyFormSchema = Yup.object().shape({
  name: Yup.string()
    .required('Name is required')
    .max(255, 'Name must be at most 255 characters'),
  accessMode: Yup.string().oneOf(['scoped', 'full']).required(),

  // A scoped key with nothing selected grants nothing, so it is refused here
  // rather than minted and then found to be useless.
  scopes: Yup.array()
    .of(Yup.string())
    .when('accessMode', {
      is: 'scoped',
      then: (schema: Yup.ArraySchema<any, any>) =>
        schema.min(1, 'Select at least one permission'),
    }),
  expiresInDays: Yup.string(),
});
